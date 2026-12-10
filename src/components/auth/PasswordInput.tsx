import { useState } from 'react';
import { Check, Circle, Eye, EyeOff, Lock } from 'lucide-react';
import { passwordChecks, passwordStrength } from './schemas';

interface PasswordInputProps {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  error?: string;
  placeholder?: string;
  autoComplete?: string;
  showStrength?: boolean;
  onEnter?: () => void;
}

export function PasswordInput({
  id,
  label,
  value,
  onChange,
  error,
  placeholder = '••••••••',
  autoComplete = 'current-password',
  showStrength = false,
  onEnter,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const strength = passwordStrength(value);
  const checks = passwordChecks(value);

  const barColor =
    strength.level === 3
      ? 'bg-[#256044]'
      : strength.level === 2
      ? 'bg-[#B88635]'
      : strength.level === 1
      ? 'bg-[#AD3030]'
      : 'bg-[#E3D5BE] dark:bg-[#342B24]';

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-medium text-[#2B1B12] dark:text-[#E3D5BE]">
        {label}
      </label>
      <div className="relative">
        <Lock className="w-4 h-4 text-[#6B584C] dark:text-[#9E9287] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full h-12 pl-10 pr-12 rounded-xl border text-[14px] bg-white dark:bg-[#14110F] text-[#2B1B12] dark:text-[#FAF6EE] placeholder:text-[#9E9287] transition-colors focus:outline-none focus:ring-2 ${
            error
              ? 'border-[#AD3030] focus:ring-[#AD3030]/30'
              : 'border-[#E3D5BE] dark:border-[#342B24] focus:border-[#6E1414] focus:ring-[#6E1414]/25'
          }`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 w-9 rounded-lg flex items-center justify-center text-[#6B584C] dark:text-[#9E9287] hover:bg-[#FAF6EE] dark:hover:bg-[#2A231E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      {error && (
        <p id={`${id}-error`} role="alert" className="text-[12px] text-[#AD3030] dark:text-[#F87171]">
          {error}
        </p>
      )}

      {showStrength && value.length > 0 && (
        <div className="pt-1 space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex-1 grid grid-cols-3 gap-1.5">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition-colors ${
                    strength.level >= idx ? barColor : 'bg-[#E3D5BE] dark:bg-[#342B24]'
                  }`}
                />
              ))}
            </div>
            <span className="text-[11px] font-semibold text-[#6B584C] dark:text-[#B8ADA1]">
              {strength.label}
            </span>
          </div>
          <ul className="space-y-1">
            {checks.map((c) => (
              <li
                key={c.id}
                className={`text-[12px] flex items-center gap-1.5 ${
                  c.ok ? 'text-[#256044] dark:text-[#6EE7B7]' : 'text-[#6B584C] dark:text-[#9E9287]'
                }`}
              >
                {c.ok ? <Check className="w-3.5 h-3.5" /> : <Circle className="w-3 h-3" />}
                <span>{c.label}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
