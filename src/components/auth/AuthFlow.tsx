import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { BackendSession, setRemember, setSession } from '../../lib/backend';
import { AuthCard } from './AuthCard';
import { AuthInput } from './AuthInput';
import { MobileAuthScreens } from './MobileAuthScreens';
import { WebAuthScreens, WebScreen } from './WebAuthScreens';
import { authApi, isSession, needsOnboarding } from './authApi';
import { Store } from 'lucide-react';

export function AuthFlow({
  initialScreen = 'login',
  onSuccess,
  onBack,
}: {
  initialScreen?: WebScreen | 'mobile';
  onSuccess: (s: BackendSession) => void;
  onBack?: () => void;
}) {
  const isNativeOrNarrow = Capacitor.isNativePlatform() || (typeof window !== 'undefined' && window.innerWidth < 640);
  const [mode, setMode] = useState<'web' | 'mobile'>(
    initialScreen === 'mobile' ? 'mobile' : initialScreen === 'login' && isNativeOrNarrow ? 'mobile' : 'web'
  );
  const [webScreen, setWebScreen] = useState<WebScreen>(initialScreen === 'mobile' ? 'login' : initialScreen);
  const [dark, setDark] = useState(() => localStorage.getItem('cafe_auth_dark') === '1');
  const [ghPending, setGhPending] = useState<{ code: string; email: string } | null>(null);
  const [cafeName, setCafeName] = useState('');
  const [ghErr, setGhErr] = useState('');

  // Complete GitHub OAuth callback if ?code= is in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    if (!code || !state || state !== sessionStorage.getItem('cafe-gh-state')) return;
    sessionStorage.removeItem('cafe-gh-state');
    window.history.replaceState({}, '', window.location.pathname + window.location.hash);
    authApi.github(code).then((res) => {
      if (needsOnboarding(res)) setGhPending({ code, email: res.email });
      else if (isSession(res)) { setRemember(true); setSession(res); onSuccess(res); }
    }).catch((e) => setGhErr((e as Error).message));
  }, []);

  const toggleDark = () => {
    setDark((d) => {
      const next = !d;
      localStorage.setItem('cafe_auth_dark', next ? '1' : '0');
      return next;
    });
  };

  if (ghPending) {
    return (
      <AuthCard title="Name your cafe" subtitle={`Signed in with GitHub (${ghPending.email})`} dark={dark} onToggleDark={toggleDark}>
        <AuthInput id="gh-cafe" label="Cafe / Restaurant Name" value={cafeName} onChange={setCafeName} error={ghErr} leftIcon={<Store className="w-4 h-4" />} placeholder="Urban Crave" />
        <button
          type="button"
          onClick={async () => {
            if (cafeName.trim().length < 2) { setGhErr('Enter your cafe name'); return; }
            const res = await authApi.github(ghPending.code, cafeName.trim());
            if (isSession(res)) { setRemember(true); setSession(res); onSuccess(res); }
          }}
          className="w-full h-12 rounded-xl bg-[#6E1414] text-white font-semibold"
        >
          Create My Cafe
        </button>
      </AuthCard>
    );
  }

  if (mode === 'mobile') {
    return (
      <MobileAuthScreens
        onSuccess={onSuccess}
        onSwitchToEmail={() => { setWebScreen('login'); setMode('web'); }}
        onBack={onBack}
      />
    );
  }

  return (
    <WebAuthScreens
      screen={webScreen}
      dark={dark}
      onToggleDark={toggleDark}
      onNavigate={setWebScreen}
      onSuccess={onSuccess}
      onSwitchToMobile={() => setMode('mobile')}
      onBack={onBack}
    />
  );
}
