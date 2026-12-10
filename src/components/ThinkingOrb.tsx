import React from 'react';

export type ThinkingOrbState = 'idle' | 'thinking' | 'searching' | 'processing' | 'done' | 'error';

interface ThinkingOrbProps {
  state?: ThinkingOrbState;
  size?: number;
  className?: string;
}

/**
 * Animated Thinking Orb for both Web & Capacitor Android App.
 * Inspired by libraries.dev/orbs without requiring React Native Skia.
 */
export function ThinkingOrb({ state = 'thinking', size = 48, className = '' }: ThinkingOrbProps) {
  const palette: Record<ThinkingOrbState, { a: string; b: string; c: string }> = {
    idle: { a: '#B88635', b: '#D4AF63', c: '#E3D5BE' },
    thinking: { a: '#6E1414', b: '#B88635', c: '#D4AF63' },
    searching: { a: '#6E1414', b: '#256044', c: '#D4AF63' },
    processing: { a: '#825400', b: '#6E1414', c: '#B88635' },
    done: { a: '#256044', b: '#3D580B', c: '#95D5B2' },
    error: { a: '#AD3030', b: '#6E1414', c: '#F4A261' },
  };

  const colors = palette[state];
  const uid = React.useId().replace(/:/g, '');
  const isActive = state === 'thinking' || state === 'searching' || state === 'processing';

  return (
    <div
      role="status"
      aria-label={`Status: ${state}`}
      className={`inline-flex items-center justify-center relative select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} className="overflow-visible">
        <defs>
          <radialGradient id={`orb-grad-${uid}`} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor={colors.c} />
            <stop offset="55%" stopColor={colors.b} />
            <stop offset="100%" stopColor={colors.a} />
          </radialGradient>
          <filter id={`orb-glow-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {isActive && (
          <circle
            cx="50"
            cy="50"
            r="44"
            fill="none"
            stroke={colors.b}
            strokeWidth="2.5"
            strokeDasharray="36 22"
            opacity="0.65"
          >
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="0 50 50"
              to="360 50 50"
              dur={state === 'searching' ? '1.4s' : '2.2s'}
              repeatCount="indefinite"
            />
          </circle>
        )}

        <circle
          cx="50"
          cy="50"
          r="34"
          fill={`url(#orb-grad-${uid})`}
          filter={`url(#orb-glow-${uid})`}
        >
          {isActive && (
            <animate
              attributeName="r"
              values="32;36;32"
              dur={state === 'searching' ? '1.1s' : '1.6s'}
              repeatCount="indefinite"
            />
          )}
        </circle>

        <ellipse cx="40" cy="37" rx="11" ry="6" fill="#FFFFFF" opacity="0.38" transform="rotate(-25 40 37)" />
      </svg>
    </div>
  );
}
