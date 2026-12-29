import { useState, type FormEvent } from 'react';
import { Lock, MessageSquare } from 'lucide-react';

export interface AuthSession {
  token: string;
  device_id: string;
  user: { id: string; username: string; display_name: string };
}

const API = (import.meta.env.VITE_API_URL as string | undefined) || '/api';

export function AuthScreen({ onAuth }: { onAuth: (session: AuthSession) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const deviceId = localStorage.getItem('flashchat_device_id') || undefined;
      const body =
        mode === 'login'
          ? { username, password, device_id: deviceId }
          : { username, display_name: displayName || username, password };
      const res = await fetch(`${API}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || 'Authentication failed');
      localStorage.setItem('flashchat_device_id', data.device_id);
      onAuth(data as AuthSession);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach server');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-950">
      <form onSubmit={submit} className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">FlashChat</h1>
            <p className="text-xs text-slate-400">Local-First · Store-and-Delete Messaging</p>
          </div>
        </div>

        {error && <div className="text-xs text-red-300 bg-red-950/60 border border-red-800 rounded-lg px-3 py-2">{error}</div>}

        <div className="space-y-3">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            required
            className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
          />
          {mode === 'register' && (
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Display name"
              required
              className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
            />
          )}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 chars)"
            required
            className="w-full h-10 px-3 rounded-lg bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full h-10 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm disabled:opacity-60 cursor-pointer"
        >
          {busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
        </button>

        <button
          type="button"
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          className="w-full text-xs text-slate-400 hover:text-emerald-400 cursor-pointer"
        >
          {mode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign in'}
        </button>

        <div className="pt-2 border-t border-slate-800 flex items-center gap-2 text-[11px] text-slate-500">
          <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>Chats are stored locally in IndexedDB; messages are deleted from servers on delivery.</span>
        </div>
      </form>
    </div>
  );
}
