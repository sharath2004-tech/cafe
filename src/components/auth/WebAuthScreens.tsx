import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, KeyRound, Loader2, Mail, Store, User as UserIcon } from 'lucide-react';
import { ApiError, BackendSession, setRemember, setSession } from '../../lib/backend';
import { AuthCard } from './AuthCard';
import { AuthInput } from './AuthInput';
import { OtpBoxes } from './OtpBoxes';
import { PasswordInput } from './PasswordInput';
import { SocialButton } from './SocialButton';
import { authApi, GITHUB_CLIENT_ID, GOOGLE_CLIENT_ID, isSession, needsOnboarding, startGithubLogin } from './authApi';
import { forgotSchema, loginSchema, otpSchema, pinLoginSchema, resetSchema, signupSchema, validate } from './schemas';

export type WebScreen = 'login' | 'signup' | 'verify' | 'forgot' | 'reset';

interface Props {
  screen: WebScreen;
  dark: boolean;
  onToggleDark: () => void;
  onNavigate: (s: WebScreen) => void;
  onSuccess: (s: BackendSession) => void;
  onSwitchToMobile?: () => void;
  onBack?: () => void;
}

declare global {
  interface Window {
    google?: any;
  }
}

export function WebAuthScreens({
  screen,
  dark,
  onToggleDark,
  onNavigate,
  onSuccess,
  onSwitchToMobile,
  onBack,
}: Props) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'field_error' | 'server_error'>('idle');
  const [serverError, setServerError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loginMode, setLoginMode] = useState<'password' | 'pin'>('password');

  // Form fields
  const [name, setName] = useState('');
  const [cafeName, setCafeName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [remember, setRememberMe] = useState(true);
  const [code, setCode] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [resendSec, setResendSec] = useState(0);
  const [devCode, setDevCode] = useState<string | undefined>();

  // Social onboarding
  const [socialPending, setSocialPending] = useState<{ provider: 'google' | 'github'; token: string; email: string } | null>(null);
  const googleDivRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setErrors({});
    setServerError('');
    setStatus('idle');
  }, [screen, loginMode]);

  useEffect(() => {
    if (resendSec <= 0) return;
    const t = window.setTimeout(() => setResendSec((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendSec]);

  useEffect(() => {
    if (screen !== 'login' || !GOOGLE_CLIENT_ID) return;
    const init = () => {
      if (!window.google?.accounts?.id || !googleDivRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (resp: { credential: string }) => {
          setStatus('loading');
          setServerError('');
          try {
            const res = await authApi.google(resp.credential);
            if (needsOnboarding(res)) {
              setSocialPending({ provider: 'google', token: resp.credential, email: res.email });
              setStatus('idle');
            } else if (isSession(res)) {
              setRemember(remember);
              setSession(res);
              setStatus('success');
              onSuccess(res);
            }
          } catch (e) {
            setStatus('server_error');
            setServerError((e as Error).message);
          }
        },
      });
      googleDivRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleDivRef.current, { theme: dark ? 'filled_black' : 'outline', size: 'large', width: 356 });
    };
    if (window.google?.accounts?.id) init();
    else {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = init;
      document.head.appendChild(s);
    }
  }, [screen, dark, remember]);

  const handleApiError = (e: unknown) => {
    if (e instanceof ApiError && e.code === 'email_unverified') {
      setStatus('idle');
      setResendSec(30);
      onNavigate('verify');
      return;
    }
    setStatus('server_error');
    setServerError((e as Error).message);
    setShakeKey((k) => k + 1);
  };

  const submitLogin = async () => {
    if (loginMode === 'pin') {
      const v = validate(pinLoginSchema, { username, pin });
      if (!v.ok) { setErrors(v.errors); setStatus('field_error'); return; }
      setStatus('loading'); setErrors({}); setServerError('');
      try {
        const s = await authApi.loginPin(v.data.username, v.data.pin);
        setRemember(remember);
        setSession(s);
        setStatus('success');
        onSuccess(s);
      } catch (e) { handleApiError(e); }
      return;
    }
    const v = validate(loginSchema, { email, password });
    if (!v.ok) { setErrors(v.errors); setStatus('field_error'); return; }
    setStatus('loading'); setErrors({}); setServerError('');
    try {
      const s = await authApi.loginPassword(v.data.email, v.data.password);
      setRemember(remember);
      setSession(s);
      setStatus('success');
      onSuccess(s);
    } catch (e) { handleApiError(e); }
  };

  const submitSignup = async () => {
    const v = validate(signupSchema, { name, cafeName, email, password });
    if (!v.ok) { setErrors(v.errors); setStatus('field_error'); return; }
    setStatus('loading'); setErrors({}); setServerError('');
    try {
      const res = await authApi.register({
        name: v.data.name, email: v.data.email, password: v.data.password, cafe_name: v.data.cafeName,
      });
      setDevCode(res.dev_code);
      setCode('');
      setResendSec(30);
      setStatus('idle');
      onNavigate('verify');
    } catch (e) { handleApiError(e); }
  };

  const submitVerify = async (overrideCode?: string) => {
    const c = overrideCode ?? code;
    const v = validate(otpSchema, { code: c });
    if (!v.ok) { setErrors(v.errors); setStatus('field_error'); setShakeKey((k) => k + 1); return; }
    setStatus('loading'); setErrors({}); setServerError('');
    try {
      const s = await authApi.verifyEmail(email, v.data.code);
      setRemember(true);
      setSession(s);
      setStatus('success');
      onSuccess(s);
    } catch (e) { handleApiError(e); }
  };

  const submitForgot = async () => {
    const v = validate(forgotSchema, { email });
    if (!v.ok) { setErrors(v.errors); setStatus('field_error'); return; }
    setStatus('loading'); setErrors({}); setServerError('');
    try {
      const res = await authApi.forgot(v.data.email);
      setDevCode(res.dev_code);
      setCode('');
      setPassword('');
      setResendSec(30);
      setStatus('idle');
      onNavigate('reset');
    } catch (e) { handleApiError(e); }
  };

  const submitReset = async () => {
    const v = validate(resetSchema, { code, password });
    if (!v.ok) { setErrors(v.errors); setStatus('field_error'); return; }
    setStatus('loading'); setErrors({}); setServerError('');
    try {
      await authApi.reset(email, v.data.code, v.data.password);
      setStatus('success');
      onNavigate('login');
    } catch (e) { handleApiError(e); }
  };

  const completeSocialOnboarding = async () => {
    if (!socialPending || cafeName.trim().length < 2) {
      setErrors({ cafeName: 'Enter your cafe or restaurant name' });
      return;
    }
    setStatus('loading');
    try {
      const res = socialPending.provider === 'google'
        ? await authApi.google(socialPending.token, cafeName.trim())
        : await authApi.github(socialPending.token, cafeName.trim());
      if (isSession(res)) {
        setRemember(true);
        setSession(res);
        setSocialPending(null);
        onSuccess(res);
      }
    } catch (e) { handleApiError(e); }
  };

  const titles: Record<WebScreen, { t: string; s: string }> = {
    login: { t: 'Welcome back', s: 'Sign in to your Urban Crave dashboard' },
    signup: { t: 'Create your account', s: 'Launch your cafe POS with a 14-day free trial' },
    verify: { t: 'Verify your email', s: `Enter the 6-digit code sent to ${email}` },
    forgot: { t: 'Forgot password?', s: "Enter your email and we'll send a reset code" },
    reset: { t: 'Check your inbox', s: `Enter the 6-digit code sent to ${email}` },
  };

  if (socialPending) {
    return (
      <AuthCard title="Name your cafe" subtitle={`Signed in as ${socialPending.email}`} dark={dark} onToggleDark={onToggleDark} onBack={() => setSocialPending(null)}>
        <AuthInput id="social-cafe" label="Cafe / Restaurant Name" value={cafeName} onChange={setCafeName} error={errors.cafeName} leftIcon={<Store className="w-4 h-4" />} placeholder="e.g. Urban Crave" />
        {serverError && <ErrorBanner msg={serverError} />}
        <PrimaryBtn loading={status === 'loading'} label="Create My Cafe" onClick={completeSocialOnboarding} />
      </AuthCard>
    );
  }

  return (
    <AuthCard title={titles[screen].t} subtitle={titles[screen].s} dark={dark} onToggleDark={onToggleDark} onBack={onBack}>
      {serverError && <ErrorBanner msg={serverError} />}

      {screen === 'login' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#FAF6EE] dark:bg-[#14110F] border border-[#E3D5BE] dark:border-[#342B24]">
            {([['password', 'Email & Password'], ['pin', 'Staff Quick PIN']] as const).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => setLoginMode(m)}
                className={`h-9 rounded-lg text-[12px] font-semibold transition-all ${
                  loginMode === m ? 'bg-white dark:bg-[#241E1A] text-[#6E1414] dark:text-[#D4AF63] shadow-sm' : 'text-[#6B584C] dark:text-[#9E9287]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {loginMode === 'password' ? (
            <>
              <AuthInput id="login-email" label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={errors.email} leftIcon={<Mail className="w-4 h-4" />} placeholder="owner@urbancrave.in" />
              <PasswordInput id="login-pw" label="Password" value={password} onChange={setPassword} error={errors.password} onEnter={submitLogin} />
              <div className="flex items-center justify-between text-[13px]">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input type="checkbox" checked={remember} onChange={(e) => setRememberMe(e.target.checked)} className="rounded border-[#E3D5BE] text-[#6E1414] focus:ring-[#6E1414]" />
                  <span>Remember me</span>
                </label>
                <button type="button" onClick={() => onNavigate('forgot')} className="font-semibold text-[#6E1414] dark:text-[#D4AF63] hover:underline">
                  Forgot password?
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                {([
                  ['cashier', 'Cashier / POS'],
                  ['kitchen', 'Kitchen / Chef'],
                  ['owner', 'Admin / Owner'],
                ] as const).map(([u, lbl]) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUsername(u)}
                    className={`h-10 px-2 rounded-lg border text-[12px] font-semibold transition-colors ${
                      username === u
                        ? 'bg-[#FDF4E7] dark:bg-[#2A201C] border-[#6E1414] text-[#6E1414] dark:text-[#D4AF63]'
                        : 'bg-white dark:bg-[#14110F] border-[#E3D5BE] dark:border-[#342B24] text-[#6B584C] dark:text-[#B8ADA1]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <AuthInput id="pin-user" label="Username or Email" value={username} onChange={setUsername} error={errors.username} leftIcon={<KeyRound className="w-4 h-4" />} placeholder="owner / cashier / kitchen" />
              <PasswordInput id="pin-code" label="Counter PIN (4–6 digits)" value={pin} onChange={(v) => setPin(v.replace(/\D/g, '').slice(0, 6))} error={errors.pin} placeholder="••••" onEnter={submitLogin} />
            </>
          )}

          <PrimaryBtn loading={status === 'loading'} label="Sign in" onClick={submitLogin} />

          <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-[#6B584C] dark:text-[#9E9287]">
            <span className="flex-1 h-px bg-[#E3D5BE] dark:bg-[#342B24]" />
            <span>or continue with</span>
            <span className="flex-1 h-px bg-[#E3D5BE] dark:bg-[#342B24]" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {GOOGLE_CLIENT_ID ? (
              <div ref={googleDivRef} className="col-span-2 flex justify-center" />
            ) : (
              <SocialButton
                provider="google"
                label="Google"
                onClick={() => setServerError('Set VITE_GOOGLE_CLIENT_ID & GOOGLE_CLIENT_ID in .env to enable Google sign-in.')}
              />
            )}
            <SocialButton
              provider="github"
              label="GitHub"
              onClick={() => (GITHUB_CLIENT_ID ? startGithubLogin() : setServerError('Set VITE_GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET in .env to enable GitHub sign-in.'))}
            />
          </div>

          <div className="pt-2 text-center text-[13px] text-[#6B584C] dark:text-[#B8ADA1] space-y-2">
            <div>
              Don&apos;t have an account?{' '}
              <button type="button" onClick={() => onNavigate('signup')} className="font-semibold text-[#6E1414] dark:text-[#D4AF63] hover:underline">
                Sign up
              </button>
            </div>
            {onSwitchToMobile && (
              <div>
                <button type="button" onClick={onSwitchToMobile} className="text-[12px] underline hover:text-[#2B1B12] dark:hover:text-white">
                  Sign in with Mobile OTP instead
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {screen === 'signup' && (
        <div className="space-y-4">
          <AuthInput id="su-name" label="Full name" value={name} onChange={setName} error={errors.name} leftIcon={<UserIcon className="w-4 h-4" />} placeholder="Asha Rao" />
          <AuthInput id="su-cafe" label="Cafe / Restaurant name (optional)" value={cafeName} onChange={setCafeName} error={errors.cafeName} leftIcon={<Store className="w-4 h-4" />} placeholder="Chai Stop" />
          <AuthInput id="su-email" label="Email" type="email" autoComplete="email" value={email} onChange={setEmail} error={errors.email} leftIcon={<Mail className="w-4 h-4" />} placeholder="asha@example.com" />
          <PasswordInput id="su-pw" label="Password" value={password} onChange={setPassword} error={errors.password} autoComplete="new-password" showStrength onEnter={submitSignup} />
          <PrimaryBtn loading={status === 'loading'} label="Create account" onClick={submitSignup} />
          <p className="text-[11px] text-center text-[#6B584C] dark:text-[#9E9287]">
            By creating an account you agree to our Terms of Service and Privacy Policy.
          </p>
          <div className="text-center text-[13px] text-[#6B584C] dark:text-[#B8ADA1]">
            Already have an account?{' '}
            <button type="button" onClick={() => onNavigate('login')} className="font-semibold text-[#6E1414] dark:text-[#D4AF63] hover:underline">
              Sign in
            </button>
          </div>
        </div>
      )}

      {screen === 'verify' && (
        <div className="space-y-4">
          {devCode && <DevCodeBanner code={devCode} />}
          <OtpBoxes value={code} onChange={setCode} onComplete={submitVerify} error={errors.code} shakeKey={shakeKey} disabled={status === 'loading'} />
          <PrimaryBtn loading={status === 'loading'} disabled={code.length < 6} label="Verify & Continue" onClick={() => submitVerify()} />
          <div className="flex items-center justify-between text-[13px] text-[#6B584C] dark:text-[#B8ADA1]">
            <button type="button" onClick={() => onNavigate('signup')} className="hover:underline">Change email</button>
            <button
              type="button"
              disabled={resendSec > 0}
              onClick={async () => {
                const r = await authApi.resend(email, 'verify').catch(() => null);
                if (r?.dev_code) setDevCode(r.dev_code);
                setResendSec(30);
              }}
              className="font-semibold text-[#6E1414] dark:text-[#D4AF63] disabled:opacity-50"
            >
              {resendSec > 0 ? `Resend in ${resendSec}s` : 'Resend code'}
            </button>
          </div>
        </div>
      )}

      {screen === 'forgot' && (
        <div className="space-y-4">
          <AuthInput id="fg-email" label="Email" type="email" value={email} onChange={setEmail} error={errors.email} leftIcon={<Mail className="w-4 h-4" />} placeholder="owner@urbancrave.in" />
          <PrimaryBtn loading={status === 'loading'} label="Send reset code" onClick={submitForgot} />
          <div className="text-center">
            <button type="button" onClick={() => onNavigate('login')} className="text-[13px] font-semibold text-[#6E1414] dark:text-[#D4AF63] hover:underline">
              ← Back to sign in
            </button>
          </div>
        </div>
      )}

      {screen === 'reset' && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-[#EAF5EE] dark:bg-[#192B22] border border-[#256044]/30 text-[#256044] dark:text-[#6EE7B7] text-[13px] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Check your inbox for the 6-digit reset code.</span>
          </div>
          {devCode && <DevCodeBanner code={devCode} />}
          <OtpBoxes value={code} onChange={setCode} error={errors.code} shakeKey={shakeKey} disabled={status === 'loading'} />
          <PasswordInput id="rs-pw" label="New password" value={password} onChange={setPassword} error={errors.password} autoComplete="new-password" showStrength onEnter={submitReset} />
          <PrimaryBtn loading={status === 'loading'} label="Update password" onClick={submitReset} />
          <div className="flex items-center justify-between text-[13px] text-[#6B584C] dark:text-[#B8ADA1]">
            <button type="button" onClick={() => onNavigate('login')} className="hover:underline">Back to sign in</button>
            <button
              type="button"
              disabled={resendSec > 0}
              onClick={async () => {
                const r = await authApi.resend(email, 'reset').catch(() => null);
                if (r?.dev_code) setDevCode(r.dev_code);
                setResendSec(30);
              }}
              className="font-semibold text-[#6E1414] dark:text-[#D4AF63] disabled:opacity-50"
            >
              {resendSec > 0 ? `Resend in ${resendSec}s` : 'Resend code'}
            </button>
          </div>
        </div>
      )}
    </AuthCard>
  );
}

function PrimaryBtn({ loading, disabled, label, onClick }: { loading?: boolean; disabled?: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={loading || disabled}
      onClick={onClick}
      className="w-full h-12 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] focus-visible:ring-offset-2"
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      <span>{loading ? 'Please wait…' : label}</span>
    </button>
  );
}

function ErrorBanner({ msg }: { msg: string }) {
  return (
    <div role="alert" className="p-3 rounded-xl bg-[#FDECEC] dark:bg-[#2F1616] border border-[#AD3030]/30 text-[#AD3030] dark:text-[#FCA5A5] text-[13px]">
      {msg}
    </div>
  );
}

function DevCodeBanner({ code }: { code: string }) {
  return (
    <div className="p-2.5 rounded-xl bg-[#FFF2D1] dark:bg-[#2D220A] border border-[#B88635]/40 text-[#825400] dark:text-[#FCD34D] text-[12px] text-center">
      Dev preview code (no SMTP/SMS configured): <b className="tracking-widest font-mono text-[14px]">{code}</b>
    </div>
  );
}
