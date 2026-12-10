import { useState } from 'react';
import { api, BackendSession, setSession } from '../lib/backend';
import { Lock, X } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (session: BackendSession) => void;
}

export function BackendLoginModal({ isOpen, onClose, onSuccess }: Props) {
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      const s = await api<BackendSession>('/auth/login', {
        method: 'POST',
        json: { username: username.trim().toLowerCase(), pin },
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-[#FDFBF7] rounded-xl border border-[#B88635]/60 w-full max-w-[380px] p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/urban-crave-logo.jpg"
              alt="Urban Crave"
              className="w-9 h-9 rounded-full border border-[#B88635] object-cover"
            />
            <div>
              <h3 className="text-[17px] font-bold text-[#2B1B12] leading-tight">Urban Crave Sign In</h3>
              <p className="text-[11px] text-[#B88635] font-semibold uppercase tracking-wider">The Kitchen POS</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-[#6B584C] hover:bg-[#FAF6EE] rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-[12px] text-[#6B584C]">
          Sign in with your outlet username &amp; PIN (e.g. <code>owner / 1234</code>, <code>cashier / 2222</code>, <code>captain / 3333</code>, or <code>admin / 123456</code>) to connect to the backend.
        </p>
        <input
          className="w-full h-[42px] px-3 rounded border border-[#E3D5BE] text-[14px]"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoCapitalize="none"
        />
        <input
          className="w-full h-[42px] px-3 rounded border border-[#E3D5BE] text-[16px] tracking-[0.4em] text-center"
          placeholder="PIN"
          type="password"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
        />
        {err && <p className="text-[13px] text-[#AD3030]">{err}</p>}
        <button
          disabled={busy || !username || pin.length < 4}
          onClick={submit}
          className="w-full h-[44px] rounded-md bg-[#6E1414] text-white font-semibold disabled:opacity-40"
        >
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
      </div>
    </div>
  );
}
