import React, { useEffect, useRef } from 'react';

interface OtpBoxesProps {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  error?: string;
  shakeKey?: number;
  disabled?: boolean;
}

/** 6-digit OTP boxes with auto-focus, backspace navigation, auto-paste, and shake animation on error. */
export function OtpBoxes({ value, onChange, onComplete, error, shakeKey = 0, disabled }: OtpBoxesProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  useEffect(() => {
    refs.current[0]?.focus();
  }, []);

  const setAt = (idx: number, char: string) => {
    const clean = char.replace(/\D/g, '');
    if (!clean) return;
    if (clean.length > 1) {
      const next = clean.slice(0, 6);
      onChange(next);
      refs.current[Math.min(next.length, 5)]?.focus();
      if (next.length === 6) onComplete?.(next);
      return;
    }
    const arr = digits.slice();
    arr[idx] = clean;
    const joined = arr.join('');
    onChange(joined);
    if (idx < 5) refs.current[idx + 1]?.focus();
    if (joined.length === 6 && !joined.includes('')) onComplete?.(joined);
  };

  const onKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const arr = digits.slice();
      if (arr[idx]) {
        arr[idx] = '';
        onChange(arr.join(''));
      } else if (idx > 0) {
        arr[idx - 1] = '';
        onChange(arr.join(''));
        refs.current[idx - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      refs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      refs.current[idx + 1]?.focus();
    }
  };

  const onPaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    refs.current[Math.min(pasted.length, 5)]?.focus();
    if (pasted.length === 6) onComplete?.(pasted);
  };

  return (
    <div className="space-y-2">
      <div key={shakeKey} className={`grid grid-cols-6 gap-2 ${error && shakeKey > 0 ? 'shake' : ''}`}>
        {digits.map((d, idx) => (
          <input
            key={idx}
            ref={(el) => { refs.current[idx] = el; }}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={6}
            disabled={disabled}
            value={d}
            aria-label={`Digit ${idx + 1} of 6`}
            onChange={(e) => setAt(idx, e.target.value)}
            onKeyDown={(e) => onKeyDown(idx, e)}
            onPaste={onPaste}
            className={`h-13 w-full text-center text-[20px] font-bold rounded-xl border bg-white dark:bg-[#14110F] text-[#2B1B12] dark:text-[#FAF6EE] transition-colors focus:outline-none focus:ring-2 ${
              error
                ? 'border-[#AD3030] focus:ring-[#AD3030]/30'
                : 'border-[#E3D5BE] dark:border-[#342B24] focus:border-[#6E1414] focus:ring-[#6E1414]/25'
            }`}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="text-[12px] text-[#AD3030] dark:text-[#F87171] text-center">
          {error}
        </p>
      )}
    </div>
  );
}
