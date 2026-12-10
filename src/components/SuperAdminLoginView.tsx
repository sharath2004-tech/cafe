import { useState } from 'react';
import { api, BackendSession, setSession } from '../lib/backend';
import { ShieldCheck } from 'lucide-react';

export function SuperAdminLoginView({
  onSuccess,
  onBackToPos,
}: {
  onSuccess: (session: BackendSession) => void;
  onBackToPos: () => void;
}) {
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setErr('');
    try {
      const s = await api<BackendSession>('/auth/login', {
        method: 'POST',
        json: { username: username.trim().toLowerCase(), pin },
      });
      if (s.role !== 'SUPER_ADMIN') {
        setErr('This portal is for Platform Super-Admin accounts only.');
        setPin('');
        return;
      }
      setSession(s);
      onSuccess(s);
    } catch (e) {
      setErr((e as Error).message);
      setPin('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#E3D5BE] w-full max-w-[380px] p-7 space-y-5 shadow-lg">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#FDF4E7] text-[#6E1414] flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-[19px] font-bold text-[#2B1B12]">Platform Super-Admin</h1>
            <p className="text-[12px] text-[#6B584C]">SaaS Tenant &amp; Subscription Console</p>
          </div>
        </div>

        <div className="space-y-3">
          <input
            className="w-full h-11 px-3 rounded-lg border border-[#E3D5BE] text-[14px]"
            placeholder="Super-Admin username (e.g. admin)"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoCapitalize="none"
          />
          <input
            className="w-full h-11 px-3 rounded-lg border border-[#E3D5BE] text-[16px] tracking-[0.4em] text-center"
            placeholder="PIN"
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </div>

        {err && <p className="text-[13px] text-[#AD3030]">{err}</p>}

        <button
          disabled={busy || !username || pin.length < 4}
          onClick={submit}
          className="w-full h-11 rounded-lg bg-[#6E1414] hover:bg-[#550E0E] text-white font-semibold disabled:opacity-40 transition-colors"
        >
          {busy ? 'Signing in…' : 'Sign in to Super-Admin'}
        </button>

        <button
          type="button"
          onClick={onBackToPos}
          className="w-full text-center text-[12px] text-[#6B584C] hover:text-[#2B1B12]"
        >
          ← Back to Cafe POS
        </button>
      </div>
    </div>
  );
}
