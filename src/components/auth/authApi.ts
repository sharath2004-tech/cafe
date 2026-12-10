import { api, BackendSession } from '../../lib/backend';

export type CodeSent = { status: string; dev_code?: string };
export type NeedsOnboarding = { needs_onboarding: true; email: string; name: string };
export type NeedsProfile = { needs_profile: true; signup_token: string };

const post = <T,>(path: string, json: unknown) => api<T>(path, { method: 'POST', json });

/** Thin typed wrapper over the auth endpoints. Error messages are already user-safe (see api()). */
export const authApi = {
  register: (b: { name: string; email: string; password: string; cafe_name: string }) => post<CodeSent>('/auth/register', b),
  verifyEmail: (email: string, code: string) => post<BackendSession>('/auth/verify-email', { email, code }),
  resend: (email: string, purpose: 'verify' | 'reset') => post<CodeSent>('/auth/resend', { email, purpose }),
  loginPassword: (email: string, password: string) => post<BackendSession>('/auth/login-password', { email, password }),
  loginPin: (username: string, pin: string) => post<BackendSession>('/auth/login', { username, pin }),
  forgot: (email: string) => post<CodeSent>('/auth/forgot', { email }),
  reset: (email: string, code: string, new_password: string) =>
    post<{ status: string }>('/auth/reset', { email, code, new_password }),
  otpRequest: (phone: string) => post<CodeSent>('/auth/otp/request', { phone }),
  otpVerify: (phone: string, code: string) => post<BackendSession | NeedsProfile>('/auth/otp/verify', { phone, code }),
  profileSetup: (b: { signup_token: string; name: string; email?: string | null; cafe_name?: string }) =>
    post<BackendSession>('/auth/profile-setup', b),
  google: (id_token: string, cafe_name?: string) =>
    post<BackendSession | NeedsOnboarding>('/auth/google', { id_token, cafe_name }),
  github: (code: string, cafe_name?: string) => post<BackendSession | NeedsOnboarding>('/auth/github', { code, cafe_name }),
  logout: (refresh_token: string) => post('/auth/logout', { refresh_token }).catch(() => undefined),
};

export const isSession = (r: unknown): r is BackendSession => !!r && typeof r === 'object' && 'token' in (r as object);
export const needsOnboarding = (r: unknown): r is NeedsOnboarding => !!r && typeof r === 'object' && 'needs_onboarding' in (r as object);
export const needsProfile = (r: unknown): r is NeedsProfile => !!r && typeof r === 'object' && 'needs_profile' in (r as object);

export const GOOGLE_CLIENT_ID: string = (import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || '';
export const GITHUB_CLIENT_ID: string = (import.meta as any).env?.VITE_GITHUB_CLIENT_ID || '';

export function startGithubLogin() {
  const state = `cafe-gh-${crypto.randomUUID()}`;
  sessionStorage.setItem('cafe-gh-state', state);
  const redirect = encodeURIComponent(window.location.origin + '/');
  window.location.href =
    `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&scope=user:email&state=${state}&redirect_uri=${redirect}`;
}
