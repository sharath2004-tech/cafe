import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

const env = (import.meta as any).env || {};

const firebaseConfig = {
  apiKey: ((env.VITE_FIREBASE_API_KEY as string | undefined) || '').trim(),
  authDomain: ((env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) || '').trim(),
  projectId: ((env.VITE_FIREBASE_PROJECT_ID as string | undefined) || '').trim(),
  appId: ((env.VITE_FIREBASE_APP_ID as string | undefined) || '').trim(),
};

export const isFirebasePhoneConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId
);

let cachedAuth: Auth | null = null;

export function getFirebaseAuth(): Auth | null {
  if (!isFirebasePhoneConfigured) return null;
  if (cachedAuth) return cachedAuth;
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  cachedAuth = getAuth(app);
  return cachedAuth;
}
