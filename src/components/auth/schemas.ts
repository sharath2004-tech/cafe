import { z } from 'zod';

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export const emailField = z
  .string()
  .trim()
  .min(1, 'Enter your email address')
  .regex(EMAIL_RE, 'Enter a valid email address, like name@example.com');

const newPassword = z
  .string()
  .min(8, 'Use at least 8 characters')
  .regex(/\d/, 'Add at least one number')
  .regex(/[^A-Za-z0-9]/, 'Add at least one symbol, like ! or #');

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Enter your password'),
});

export const pinLoginSchema = z.object({
  username: z.string().trim().min(1, 'Enter your username or email'),
  pin: z.string().regex(/^\d{4,6}$/, 'PIN must be 4 to 6 digits'),
});

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100),
  cafeName: z.string().trim().max(80, 'Keep the name under 80 characters'),
  email: emailField,
  password: newPassword,
});

export const forgotSchema = z.object({ email: emailField });

export const resetSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code from your email'),
  password: newPassword,
});

export const otpSchema = z.object({ code: z.string().regex(/^\d{6}$/, 'Enter all 6 digits') });

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(100),
  email: z
    .string()
    .trim()
    .refine((v) => v === '' || EMAIL_RE.test(v), 'Enter a valid email address or leave it empty'),
  cafeName: z.string().trim().max(80, 'Keep the name under 80 characters'),
});

export const cafeNameSchema = z.object({
  cafeName: z.string().trim().min(2, 'Enter your cafe or restaurant name').max(80),
});

export const COUNTRIES = [
  { code: 'IN', dial: '+91', flag: '🇮🇳', name: 'India', min: 10, max: 10 },
  { code: 'US', dial: '+1', flag: '🇺🇸', name: 'United States', min: 10, max: 10 },
  { code: 'GB', dial: '+44', flag: '🇬🇧', name: 'United Kingdom', min: 10, max: 10 },
  { code: 'AE', dial: '+971', flag: '🇦🇪', name: 'UAE', min: 8, max: 9 },
  { code: 'SG', dial: '+65', flag: '🇸🇬', name: 'Singapore', min: 8, max: 8 },
  { code: 'AU', dial: '+61', flag: '🇦🇺', name: 'Australia', min: 9, max: 9 },
] as const;

export type Country = (typeof COUNTRIES)[number];

export function validatePhone(digits: string, c: Country): string | undefined {
  if (!digits) return 'Enter your mobile number';
  if (digits.length < c.min || digits.length > c.max) {
    return c.min === c.max ? `Enter a ${c.min}-digit number` : `Enter a ${c.min}–${c.max} digit number`;
  }
  if (c.code === 'IN' && !/^[6-9]/.test(digits)) return 'Indian mobile numbers start with 6, 7, 8 or 9';
  return undefined;
}

export const passwordChecks = (pw: string) => [
  { id: 'len', label: 'At least 8 characters', ok: pw.length >= 8 },
  { id: 'num', label: 'One number', ok: /\d/.test(pw) },
  { id: 'sym', label: 'One symbol (e.g. ! # $)', ok: /[^A-Za-z0-9]/.test(pw) },
];

export type Strength = { level: 0 | 1 | 2 | 3; label: 'Too short' | 'Weak' | 'Medium' | 'Strong' };

export function passwordStrength(pw: string): Strength {
  if (!pw) return { level: 0, label: 'Too short' };
  const passed = passwordChecks(pw).filter((c) => c.ok).length;
  const variety = [/[a-z]/, /[A-Z]/].filter((r) => r.test(pw)).length;
  if (passed === 3 && pw.length >= 10 && variety === 2) return { level: 3, label: 'Strong' };
  if (passed === 3) return { level: 2, label: 'Medium' };
  if (passed === 2) return { level: 2, label: 'Medium' };
  return { level: 1, label: 'Weak' };
}

/** zod-version-agnostic: first message per field */
export function fieldErrors(error: { issues: { path: PropertyKey[]; message: string }[] }): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) {
    const k = String(i.path[0] ?? '_');
    if (!out[k]) out[k] = i.message;
  }
  return out;
}

export function validate<T extends z.ZodTypeAny>(schema: T, values: unknown) {
  const r = schema.safeParse(values);
  return r.success ? ({ ok: true as const, data: r.data as z.infer<T>, errors: {} as Record<string, string> })
    : ({ ok: false as const, data: null, errors: fieldErrors(r.error) });
}
