import React from 'react';

interface AuthInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  error?: string;
  leftIcon?: React.ReactNode;
}

export function AuthInput({ id, label, value, onChange, error, leftIcon, className = '', ...rest }: AuthInputProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-medium text-[#2B1B12] dark:text-[#E3D5BE]">
        {label}
      </label>
      <div className="relative">
        {leftIcon && (
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6B584C] dark:text-[#9E9287] pointer-events-none">
            {leftIcon}
          </span>
        )}
        <input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`w-full h-12 ${leftIcon ? 'pl-10' : 'pl-3.5'} pr-3.5 rounded-xl border text-[14px] bg-white dark:bg-[#14110F] text-[#2B1B12] dark:text-[#FAF6EE] placeholder:text-[#9E9287] transition-colors focus:outline-none focus:ring-2 ${
            error
              ? 'border-[#AD3030] focus:ring-[#AD3030]/30'
              : 'border-[#E3D5BE] dark:border-[#342B24] focus:border-[#6E1414] focus:ring-[#6E1414]/25'
          } ${className}`}
          {...rest}
        />
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[12px] text-[#AD3030] dark:text-[#F87171]">
          {error}
        </p>
      )}
    </div>
  );
}
