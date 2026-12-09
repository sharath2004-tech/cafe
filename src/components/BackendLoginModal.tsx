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
      <div className="bg-white rounded-xl border border-[#DEDFD8] w-full max-w-[360px] p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-[#3D580B]" />
            <h3 className="text-[17px] font-bold text-[#282824]">Cloud POS Login</h3>
          </div>
          <button onClick={onClose} className="p-1 text-[#63635D] hover:bg-[#F7F6F3] rounded">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-[12px] text-[#63635D]">
          Sign in with your outlet username &amp; PIN (e.g. <code>owner / 1234</code> or <code>admin / 123456</code>) to enable cloud sync, WhatsApp orders, and reports.
        </p>
        <input
          className="w-full h-[42px] px-3 rounded border border-[#DEDFD8] text-[14px]"
          placeholder="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoCapitalize="none"
        />
        <input
          className="w-full h-[42px] px-3 rounded border border-[#DEDFD8] text-[16px] tracking-[0.4em] text-center"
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
          className="w-full h-[44px] rounded-md bg-[#3D580B] text-white font-semibold disabled:opacity-40"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </div>
    </div>
  );
}
