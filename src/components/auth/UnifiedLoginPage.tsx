import { FormEvent, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, Mail, Phone, ShieldCheck, User as UserIcon } from 'lucide-react';
import { BackendSession, setSession } from '../../lib/backend';
import { addSlugToStorefrontCart, consumePendingCartItem } from '../../lib/storefrontCart';

interface UnifiedLoginPageProps {
  initialMode?: 'login' | 'signup';
  redirectPath?: string | null;
  pendingAddSlug?: string | null;
  onAuthComplete: (session: BackendSession, targetHash: string) => void;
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
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const apiBase = ((import.meta as any).env?.VITE_API_URL as string | undefined) ?? '/api';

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login-password' : '/auth/register';
      const body =
        mode === 'login'
          ? { email: email.trim(), password }
          : { name: name.trim(), email: email.trim(), password, phone: phone.trim() || undefined, cafe_slug: 'cafe-wheat' };

      const res = await fetch(`${apiBase}${endpoint}`, {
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
            <div className="text-[11px] uppercase tracking-[0.2em] text-amber-200/80">Cafe Wheat · POS &amp; Storefront</div>
          </div>
        </a>

        <div className="space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-amber-200 text-[12px] font-semibold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            Unified Role Portal
          </span>
          <h1 className="font-serif text-4xl font-bold leading-tight">
            One login for guests, cashiers, kitchen &amp; cafe admins.
          </h1>
          <p className="text-white/75 text-[15px] leading-relaxed max-w-md">
            Sign in with your email and password — we automatically route you to your ordering menu, POS register, KDS screen, or admin dashboard.
          </p>
        </div>

        <div className="text-[12px] text-white/55">
          © 2026 Urban Crave · Multi-Tenant Cafe Platform
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E3D5BE] shadow-sm p-6 sm:p-8 space-y-6">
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

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[#FAF6EC] border border-[#E3D5BE]">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`h-10 rounded-lg text-[13px] font-bold transition-colors ${
                mode === 'login' ? 'bg-[#6E1414] text-white shadow-sm' : 'text-[#6B584C] hover:text-[#2B1B12]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setError(''); }}
              className={`h-10 rounded-lg text-[13px] font-bold transition-colors ${
                mode === 'signup' ? 'bg-[#6E1414] text-white shadow-sm' : 'text-[#6B584C] hover:text-[#2B1B12]'
              }`}
            >
              Create Customer Account
            </button>
          </div>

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

          <p className="text-[12px] text-center text-[#6B584C]">
            {mode === 'login'
              ? 'Supports Customer, Cashier, Kitchen, Cafe Admin & Super Admin accounts.'
              : 'Customer accounts can order online & track orders. Staff accounts are created by your Cafe Admin.'}
          </p>
        </div>
      </div>
    </div>
  );
}
