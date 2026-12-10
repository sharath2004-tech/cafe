import React from 'react';
import { Loader2 } from 'lucide-react';

type Provider = 'google' | 'github' | 'apple';

interface SocialButtonProps {
  provider: Provider;
  label?: string;
  loading?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

const ICONS: Record<Provider, React.ReactNode> = {
  google: (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.9 3.4 14.7 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  ),
  github: (
    <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.1 3.3 9.4 7.9 10.9.58.1.79-.25.79-.55v-2.1c-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.7 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11 11 0 0 1 5.8 0c2.2-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.77.11 3.06.74.81 1.19 1.84 1.19 3.1 0 4.43-2.7 5.4-5.27 5.69.42.36.79 1.07.79 2.16v3.2c0 .31.21.66.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  ),
  apple: (
    <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M16.37 12.7c0-2.1 1.72-3.12 1.8-3.17-1-1.44-2.52-1.64-3.06-1.66-1.28-.13-2.53.77-3.19.77-.67 0-1.68-.75-2.77-.73-1.4.02-2.7.83-3.42 2.09-1.48 2.57-.38 6.36 1.04 8.43.7 1.02 1.53 2.15 2.63 2.11 1.06-.04 1.46-.68 2.75-.68 1.28 0 1.65.68 2.76.65 1.14-.02 1.86-1.03 2.55-2.05.82-1.18 1.15-2.34 1.17-2.4-.03-.01-2.26-.87-2.26-3.36ZM14.3 6.53c.57-.7.96-1.67.85-2.64-.83.03-1.85.56-2.44 1.25-.53.61-.99 1.61-.87 2.55.93.07 1.88-.47 2.46-1.16Z" />
    </svg>
  ),
};

const LABELS: Record<Provider, string> = {
  google: 'Google',
  github: 'GitHub',
  apple: 'Apple',
};

export function SocialButton({ provider, label, loading, disabled, onClick }: SocialButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      onClick={onClick}
      aria-label={label || `Continue with ${LABELS[provider]}`}
      className="w-full h-12 px-4 rounded-xl border border-[#E3D5BE] dark:border-[#342B24] bg-white dark:bg-[#14110F] hover:bg-[#FAF6EE] dark:hover:bg-[#241E1A] text-[#2B1B12] dark:text-[#FAF6EE] text-[14px] font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : ICONS[provider]}
      <span>{label || `Continue with ${LABELS[provider]}`}</span>
    </button>
  );
}
