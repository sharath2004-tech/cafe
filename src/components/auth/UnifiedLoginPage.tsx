import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Smartphone,
  User as UserIcon,
} from 'lucide-react';
import { API_BASE, BackendSession, setSession } from '../../lib/backend';
import { addSlugToStorefrontCart, consumePendingCartItem } from '../../lib/storefrontCart';

interface UnifiedLoginPageProps {
  initialMode?: 'login' | 'signup';
  redirectPath?: string | null;
  pendingAddSlug?: string | null;
  onAuthComplete: (session: BackendSession, targetHash: string) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: { client_id: string; callback: (resp: { credential?: string }) => void }) => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
  }
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.65z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.94H1.3v3.09A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.61H1.3a12 12 0 0 0 0 10.78l4-3.09z" />
      <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.61l4 3.09c.94-2.83 3.58-4.94 6.7-4.94z" />
    </svg>
  );
}

export function getPostLoginHash(role: BackendSession['role'], redirectPath?: string | null): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return '#/super-admin';
    case 'CAFE_ADMIN':
    case 'OWNER':
      return '#/admin';
    case 'CASHIER':
      return '#/register';
    case 'KITCHEN':
      return '#/kitchen';
    case 'CAPTAIN':
      return '#/tables';
    case 'CUSTOMER':
    default: {
      if (redirectPath && redirectPath.startsWith('/')) {
        return `#${redirectPath}`;
      }
      return '#/menu';
    }
  }
}

export function UnifiedLoginPage({
  initialMode = 'login',
  redirectPath,
  pendingAddSlug,
  onAuthComplete,
}: UnifiedLoginPageProps) {
  const [mode, setMode] = useState<'login' | 'otp' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  // Mobile OTP state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(0);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const googleClientId = (((import.meta as any).env?.VITE_GOOGLE_CLIENT_ID as string | undefined) || '').trim();

  const finalizeSession = (session: BackendSession) => {
    setSession(session);
    const pendingSlug = consumePendingCartItem(pendingAddSlug);
    if (session.role === 'CUSTOMER' && pendingSlug) {
      addSlugToStorefrontCart(pendingSlug);
      onAuthComplete(session, '#/menu?cart=open');
      return;
    }
    const target = getPostLoginHash(session.role, redirectPath);
    onAuthComplete(session, target);
  };

  useEffect(() => {
    if (resendTimer <= 0) return;
    const t = window.setInterval(() => setResendTimer((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [resendTimer]);

  useEffect(() => {
    if (!googleClientId) return;
    const initGoogle = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (resp) => {
          if (!resp.credential) return;
          setError('');
          setLoading(true);
          try {
            const res = await fetch(`${API_BASE}/auth/google`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id_token: resp.credential }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              setError(typeof data?.detail === 'string' ? data.detail : 'Google sign-in failed');
              return;
            }
            if (data?.token) {
              finalizeSession(data as BackendSession);
            } else {
              setError(typeof data?.detail === 'string' ? data.detail : 'Google sign-in did not return a session token.');
            }
          } catch {
            setError('Unable to complete Google sign-in.');
          } finally {
            setLoading(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 360,
        shape: 'rectangular',
        text: 'continue_with',
      });
    };

    if (window.google?.accounts?.id) {
      initGoogle();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.head.appendChild(script);
  }, [googleClientId]);

  const formatIndianPhone = (raw: string) => {
    const digits = raw.replace(/[^\d+]/g, '');
    return digits.startsWith('+') ? digits : `+91${digits}`;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login-password' : '/auth/register';
      const body =
        mode === 'login'
          ? { email: email.trim(), password }
          : {
              name: name.trim(),
              email: email.trim(),
              password,
              phone: phone.trim() ? formatIndianPhone(phone) : undefined,
              cafe_slug: 'cafe-wheat',
            };

      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          typeof data?.detail === 'string'
            ? data.detail
            : data?.detail?.message ||
              (Array.isArray(data?.detail) ? data.detail[0]?.msg : null) ||
              'Authentication failed. Please check your details.';
        setError(msg);
        return;
      }
      finalizeSession(data as BackendSession);
    } catch {
      setError('Unable to reach the server. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: formatIndianPhone(otpPhone) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data?.detail === 'string' ? data.detail : 'Enter a valid 10-digit mobile number.');
        return;
      }
      setOtpSent(true);
      setResendTimer(30);
      setDevCodeHint(data?.dev_code ?? null);
    } catch {
      setError('Unable to send OTP right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: formatIndianPhone(otpPhone), code: otpCode.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data?.detail === 'string' ? data.detail : 'Invalid OTP code.');
        return;
      }
      if (data?.needs_profile && data?.signup_token) {
        const setup = await fetch(`${API_BASE}/auth/profile-setup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            signup_token: data.signup_token,
            name: `Guest ${otpPhone.replace(/\D/g, '').slice(-4)}`,
            cafe_name: 'Cafe Wheat',
          }),
        });
        const setupData = await setup.json().catch(() => ({}));
        if (setup.ok && setupData?.token) {
          finalizeSession(setupData as BackendSession);
          return;
        }
      }
      if (data?.token) {
        finalizeSession(data as BackendSession);
      }
    } catch {
      setError('Unable to verify OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6EC] text-[#2B1B12] flex flex-col lg:flex-row">
      {/* Left Brand Showcase (Desktop) */}
      <div className="hidden lg:flex lg:w-5/12 bg-gradient-to-br from-[#231815] via-[#4A1212] to-[#6E1414] text-white p-12 flex-col justify-between">
        <a href="#/" className="inline-flex items-center gap-3">
          <img
            src="/urban-crave-logo.jpg"
            alt="Urban Crave"
            className="w-11 h-11 rounded-full object-cover ring-2 ring-white/30"
          />
          <div>
            <div className="font-serif text-xl font-bold leading-tight">Urban Crave</div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-amber-200/80">
              Cafe Wheat · POS &amp; Storefront
            </div>
          </div>
        </a>

        <div className="space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-amber-200 text-[12px] font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            Unified Role Portal
          </span>
          <h1 className="font-serif text-4xl font-bold leading-tight">
            Sign in with Email, Mobile OTP, or Google.
          </h1>
          <p className="text-white/75 text-[15px] leading-relaxed max-w-md">
            Guests jump straight into Cafe Wheat&apos;s full menu &amp; cart, while cashiers, chefs, and cafe admins route directly to their POS workspace.
          </p>
        </div>

        <div className="text-[12px] text-white/55">
          © 2026 Cafe Wheat · Powered by CravePOS
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E3D5BE] shadow-sm p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <a
              href="#/"
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#6B584C] hover:text-[#6E1414]"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </a>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#B88635]">
              Cafe Wheat
            </span>
          </div>

          {pendingAddSlug && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#FDF4E7] border border-[#E3D5BE] text-[13px] text-[#6E1414] font-medium">
              Sign in or create a customer account to add your selected dish to the cart and view the full menu.
            </div>
          )}

          {/* Mode Tabs: Sign In | Mobile OTP | Sign Up */}
          <div className="grid grid-cols-3 p-1 rounded-xl bg-[#FAF6EC] border border-[#E3D5BE] gap-1">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`h-10 rounded-lg text-[12px] font-bold transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-[#6E1414] text-white shadow-sm' : 'text-[#6B584C] hover:text-[#2B1B12]'
              }`}
            >
              Email Login
            </button>
            <button
              type="button"
              onClick={() => { setMode('otp'); setError(''); }}
              className={`h-10 rounded-lg text-[12px] font-bold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                mode === 'otp' ? 'bg-[#6E1414] text-white shadow-sm' : 'text-[#6B584C] hover:text-[#2B1B12]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Mobile OTP
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(''); }}
              className={`h-10 rounded-lg text-[12px] font-bold transition-colors cursor-pointer ${
                mode === 'signup' ? 'bg-[#6E1414] text-white shadow-sm' : 'text-[#6B584C] hover:text-[#2B1B12]'
              }`}
            >
              Sign Up
            </button>
          </div>

          {mode === 'otp' ? (
            !otpSent ? (
              <form onSubmit={handleRequestOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                    Mobile Number (India)
                  </label>
                  <div className="flex gap-2">
                    <span className="h-12 px-3.5 rounded-xl border border-[#E3D5BE] bg-[#FAF6EC] text-[14px] font-bold text-[#2B1B12] inline-flex items-center">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      value={otpPhone}
                      onChange={(e) => setOtpPhone(e.target.value)}
                      placeholder="98765 43210"
                      className="flex-1 h-12 px-4 rounded-xl border border-[#E3D5BE] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414] text-[15px]"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[13px] text-red-700 font-medium">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] disabled:opacity-60 text-white font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Send 6-Digit OTP</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className="flex items-center justify-between text-[12px] text-[#6B584C]">
                  <span>OTP sent to <b>+91 {otpPhone.replace(/^\+91/, '')}</b></span>
                  <button
                    type="button"
                    onClick={() => { setOtpSent(false); setOtpCode(''); setDevCodeHint(null); }}
                    className="font-bold text-[#6E1414] hover:underline cursor-pointer"
                  >
                    Edit number
                  </button>
                </div>

                {devCodeHint && (
                  <div className="p-2.5 rounded-xl bg-[#FDF4E7] border border-[#E3D5BE] text-[12px] text-[#6E1414]">
                    Dev Mode OTP: <b className="font-mono tracking-widest">{devCodeHint}</b>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                    6-Digit OTP
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      required
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full h-12 pl-10 pr-4 rounded-xl border border-[#E3D5BE] font-mono tracking-[0.35em] text-[16px] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414]"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[13px] text-red-700 font-medium">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || otpCode.length < 6}
                  className="w-full h-12 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] disabled:opacity-60 text-white font-bold text-[15px] flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Verify &amp; Continue</span>
                </button>

                <div className="text-center">
                  <button
                    type="button"
                    disabled={resendTimer > 0 || loading}
                    onClick={handleRequestOtp}
                    className="text-[12px] font-semibold text-[#6B584C] hover:text-[#2B1B12] disabled:opacity-50 cursor-pointer"
                  >
                    {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'signup' && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                      Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-[#E3D5BE] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414] text-[15px]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                      Mobile Number (Optional)
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-[#E3D5BE] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414] text-[15px]"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full h-12 pl-10 pr-4 rounded-xl border border-[#E3D5BE] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414] text-[15px]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Min 8 chars, 1 number, 1 symbol' : 'Enter your password'}
                    className="w-full h-12 pl-10 pr-11 rounded-xl border border-[#E3D5BE] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414] text-[15px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B584C] hover:text-[#2B1B12]"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[13px] text-red-700 font-medium">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full h-12 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] disabled:opacity-60 text-white font-bold text-[15px] flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{mode === 'login' ? 'Sign In' : 'Create Account & Order'}</span>
              </button>
            </form>
          )}

          {/* Divider + Google Sign-In */}
          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#E3D5BE]" />
            </div>
            <div className="relative flex justify-center text-[12px]">
              <span className="bg-white px-3 text-[#6B584C]">or continue with</span>
            </div>
          </div>

          {googleClientId ? (
            <div ref={googleBtnRef} className="flex justify-center" />
          ) : (
            <button
              type="button"
              onClick={() =>
                setError(
                  'Google Sign-In is ready — set VITE_GOOGLE_CLIENT_ID in Vercel and GOOGLE_CLIENT_ID in Render to enable live Google OAuth.'
                )
              }
              className="w-full h-12 rounded-xl border border-[#E3D5BE] bg-white hover:bg-[#FAF6EC] text-[#2B1B12] text-[14px] font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <GoogleIcon />
              <span>Continue with Google</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
