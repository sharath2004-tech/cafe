import { useEffect, useRef, useState } from 'react';
import { api, BackendSession, setSession } from '../lib/backend';
import { KeyRound, Mail, Store, X } from 'lucide-react';
import { ThinkingOrb } from './ThinkingOrb';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (session: BackendSession) => void;
}

declare global {
  interface Window {
    google?: any;
  }
}

const GOOGLE_CLIENT_ID = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || '';

export function BackendLoginModal({ isOpen, onClose, onSuccess }: Props) {
  const [tab, setTab] = useState<'gmail' | 'pin'>('gmail');
  const [emailOrUser, setEmailOrUser] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // New Google user onboarding
  const [pendingGoogleToken, setPendingGoogleToken] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState('');
  const [cafeName, setCafeName] = useState('');
  const googleBtnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || tab !== 'gmail' || !GOOGLE_CLIENT_ID) return;
    const renderBtn = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: async (resp: { credential: string }) => {
          setBusy(true);
          setErr('');
          try {
            const res = await api<any>('/auth/google', { method: 'POST', json: { id_token: resp.credential } });
            if (res.needs_onboarding) {
              setPendingGoogleToken(resp.credential);
              setPendingEmail(res.email);
            } else {
              setSession(res);
              onSuccess(res);
              onClose();
            }
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        width: 320,
        text: 'continue_with',
      });
    };

    if (window.google?.accounts?.id) {
      renderBtn();
    } else {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = renderBtn;
      document.head.appendChild(s);
    }
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const submitCredentials = async () => {
    setBusy(true);
    setErr('');
    try {
      const s = await api<BackendSession>('/auth/login', {
        method: 'POST',
        json: { username: emailOrUser.trim().toLowerCase(), pin },
      });
      setSession(s);
      onSuccess(s);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  const completeGoogleOnboarding = async () => {
    if (!pendingGoogleToken || !cafeName.trim()) return;
    setBusy(true);
    setErr('');
    try {
      const s = await api<BackendSession>('/auth/google', {
        method: 'POST',
        json: { id_token: pendingGoogleToken, cafe_name: cafeName.trim() },
      });
      setSession(s);
      onSuccess(s);
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px]">
      <div className="bg-white rounded-2xl border border-[#E3D5BE] w-full max-w-[400px] p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[19px] font-bold text-[#2B1B12]">Sign in to Urban Crave POS</h3>
            <p className="text-[12px] text-[#6B584C]">Cloud sync, GST billing &amp; live kitchen orders</p>
          </div>
          <button onClick={onClose} className="p-1.5 text-[#6B584C] hover:bg-[#FAF6EE] rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {pendingGoogleToken ? (
          <div className="space-y-4">
            <div className="p-3 rounded-lg bg-[#FDF4E7] border border-[#E3D5BE] text-[13px] text-[#2B1B12]">
              Signed in as <b>{pendingEmail}</b>. Enter your restaurant or cafe name to launch your 14-day trial outlet.
            </div>
            <div className="relative">
              <Store className="w-4 h-4 text-[#6B584C] absolute left-3 top-3.5" />
              <input
                className="w-full h-11 pl-9 pr-3 rounded-lg border border-[#E3D5BE] text-[14px]"
                placeholder="Cafe / Restaurant Name"
                value={cafeName}
                onChange={(e) => setCafeName(e.target.value)}
              />
            </div>
            {err && <p className="text-[13px] text-[#AD3030]">{err}</p>}
            <button
              disabled={busy || !cafeName.trim()}
              onClick={completeGoogleOnboarding}
              className="w-full h-11 rounded-lg bg-[#6E1414] text-white font-semibold disabled:opacity-40"
            >
              {busy ? 'Creating outlet…' : 'Create My Cafe & Start'}
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#FAF6EE] border border-[#E3D5BE]">
              <button
                type="button"
                onClick={() => { setTab('gmail'); setErr(''); }}
                className={`h-9 rounded-lg text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  tab === 'gmail' ? 'bg-white text-[#6E1414] shadow-sm' : 'text-[#6B584C]'
                }`}
              >
                <Mail className="w-4 h-4" /> Gmail / Email
              </button>
              <button
                type="button"
                onClick={() => { setTab('pin'); setErr(''); }}
                className={`h-9 rounded-lg text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                  tab === 'pin' ? 'bg-white text-[#6E1414] shadow-sm' : 'text-[#6B584C]'
                }`}
              >
                <KeyRound className="w-4 h-4" /> Staff PIN
              </button>
            </div>

            {tab === 'gmail' && (
              <div className="space-y-3">
                {GOOGLE_CLIENT_ID ? (
                  <div ref={googleBtnRef} className="flex justify-center" />
                ) : (
                  <button
                    type="button"
                    onClick={() => setErr('Set VITE_GOOGLE_CLIENT_ID & GOOGLE_CLIENT_ID in .env for 1-tap Google popup, or sign in with your Gmail below.')}
                    className="w-full h-11 rounded-lg border border-[#E3D5BE] bg-white hover:bg-[#FAF6EE] text-[#2B1B12] text-[14px] font-semibold flex items-center justify-center gap-2.5 transition-colors"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.9 3.4 14.7 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"/></svg>
                    Continue with Google (Gmail)
                  </button>
                )}

                <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-[#6B584C]">
                  <span className="flex-1 h-px bg-[#E3D5BE]" />
                  <span>or email &amp; PIN</span>
                  <span className="flex-1 h-px bg-[#E3D5BE]" />
                </div>
              </div>
            )}

            <div className="space-y-3">
              <input
                className="w-full h-11 px-3.5 rounded-lg border border-[#E3D5BE] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30"
                placeholder={tab === 'gmail' ? 'Gmail address (e.g. owner@urbancrave.in)' : 'Staff username (cashier / captain)'}
                value={emailOrUser}
                onChange={(e) => setEmailOrUser(e.target.value)}
                autoCapitalize="none"
              />
              <input
                className="w-full h-11 px-3.5 rounded-lg border border-[#E3D5BE] text-[16px] tracking-[0.4em] text-center focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30"
                placeholder="PIN"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && submitCredentials()}
              />
            </div>

            {err && <p className="text-[12px] text-[#AD3030] bg-[#FDECEC] p-2.5 rounded-lg">{err}</p>}

            <button
              disabled={busy || !emailOrUser || pin.length < 4}
              onClick={submitCredentials}
              className="w-full h-11 rounded-lg bg-[#6E1414] hover:bg-[#550E0E] text-white font-semibold disabled:opacity-40 transition-colors flex items-center justify-center gap-2"
            >
              {busy && <ThinkingOrb state="thinking" size={22} />}
              {busy ? 'Signing in…' : 'Sign in'}
            </button>

            <div className="text-center pt-1">
              <a
                href="#/super-admin"
                onClick={onClose}
                className="text-[12px] text-[#6B584C] hover:text-[#2B1B12] underline"
              >
                Platform Super-Admin Login →
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
