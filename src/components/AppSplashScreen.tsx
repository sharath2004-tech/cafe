import { useEffect, useState } from 'react';

const SPLASH_SEEN_KEY = 'urban_crave_splash_seen_v1';

export function AppSplashScreen() {
  const [visible, setVisible] = useState(() => {
    try {
      return !sessionStorage.getItem(SPLASH_SEEN_KEY);
    } catch {
      return true;
    }
  });
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(SPLASH_SEEN_KEY, '1');
    } catch {
      // ignore
    }
    const exitTimer = window.setTimeout(() => setExiting(true), 2900);
    const doneTimer = window.setTimeout(() => setVisible(false), 3600);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      aria-label="Opening Urban Crave"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center overflow-hidden select-none transition-all duration-700 ease-out ${
        exiting ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          'radial-gradient(circle at 50% 42%, #6E1414 0%, #3E0D0D 46%, #1B0E0C 100%)',
      }}
    >
      {/* Ambient golden glow */}
      <div
        aria-hidden="true"
        className="absolute w-72 h-72 rounded-full blur-3xl opacity-30 pointer-events-none"
        style={{ background: 'radial-gradient(circle, #D4AF63 0%, transparent 70%)' }}
      />

      {/* Rising steam wisps */}
      <div aria-hidden="true" className="relative flex items-end justify-center gap-4 h-10 mb-1">
        <span className="splash-steam-1 w-1 h-7 rounded-full bg-gradient-to-t from-[#D4AF63]/60 to-transparent blur-[0.5px]" />
        <span className="splash-steam-2 w-1.5 h-9 rounded-full bg-gradient-to-t from-[#FAF6EE]/75 to-transparent blur-[0.5px]" />
        <span className="splash-steam-3 w-1 h-6 rounded-full bg-gradient-to-t from-[#D4AF63]/60 to-transparent blur-[0.5px]" />
      </div>

      {/* 3D Orbital Rings + App Logo Medallion */}
      <div className="cafe-3d-scene relative flex items-center justify-center w-40 h-40">
        <div
          aria-hidden="true"
          className="cafe-3d-ring cafe-3d-ring-outer"
          style={{
            borderTopColor: '#D4AF63',
            borderRightColor: 'rgba(212, 175, 99, 0.3)',
            animationDuration: '3.4s',
          }}
        />
        <div
          aria-hidden="true"
          className="cafe-3d-ring cafe-3d-ring-inner"
          style={{
            borderBottomColor: '#FAF6EE',
            borderLeftColor: 'rgba(250, 246, 238, 0.25)',
            animationDuration: '2.8s',
          }}
        />

        <div className="splash-logo-pop relative w-28 h-28 rounded-full p-1 bg-gradient-to-br from-[#F3D99B] via-[#B88635] to-[#6E1414] shadow-[0_16px_44px_rgba(0,0,0,0.55)] overflow-hidden">
          <img
            src="/urban-crave-logo.jpg"
            alt="Urban Crave Logo"
            className="w-full h-full rounded-full object-cover"
          />
          {/* Golden sheen sweep */}
          <div
            aria-hidden="true"
            className="splash-sheen pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />
        </div>
      </div>

      {/* Brand Wordmark */}
      <div className="mt-6 text-center px-6 space-y-1.5">
        <h1 className="splash-text-rise font-serif text-3xl sm:text-4xl font-bold text-[#FAF6EE] drop-shadow">
          Urban Crave
        </h1>
        <p className="splash-sub-rise text-[11px] font-semibold uppercase tracking-[0.28em] text-[#E6C782]">
          The Kitchen · Craft &amp; Fire
        </p>
      </div>

      {/* Sleek Golden Progress Bar */}
      <div className="mt-8 w-44 h-1 rounded-full bg-white/15 overflow-hidden">
        <div className="splash-progress-bar h-full w-full rounded-full bg-gradient-to-r from-[#B88635] via-[#F3D99B] to-[#D4AF63]" />
      </div>
    </div>
  );
}
