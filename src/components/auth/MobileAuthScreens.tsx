import { useEffect, useState } from 'react';
import { Loader2, Mail, Phone, Store, User as UserIcon } from 'lucide-react';
import { BackendSession, setRemember, setSession } from '../../lib/backend';
import { AuthInput } from './AuthInput';
import { OtpBoxes } from './OtpBoxes';
import { SocialButton } from './SocialButton';
import { authApi, GOOGLE_CLIENT_ID, isSession, needsProfile } from './authApi';
import { COUNTRIES, Country, otpSchema, profileSchema, validate, validatePhone } from './schemas';

export type MobileScreen = 'welcome' | 'phone' | 'otp' | 'profile';

interface Props {
  onSuccess: (s: BackendSession) => void;
  onSwitchToEmail: () => void;
  onBack?: () => void;
}

export function MobileAuthScreens({ onSuccess, onSwitchToEmail, onBack }: Props) {
  const [screen, setScreen] = useState<MobileScreen>('welcome');
  const [country, setCountry] = useState<Country>(COUNTRIES[0]);
  const [phoneDigits, setPhoneDigits] = useState('');
  const [phoneErr, setPhoneErr] = useState<string | undefined>();
  const [otp, setOtp] = useState('');
  const [otpErr, setOtpErr] = useState('');
  const [shakeKey, setShakeKey] = useState(0);
  const [resendSec, setResendSec] = useState(0);
  const [devCode, setDevCode] = useState<string | undefined>();

  // Post-OTP Profile Setup
  const [signupToken, setSignupToken] = useState('');
  const [fullName, setFullName] = useState('');
  const [optEmail, setOptEmail] = useState('');
  const [cafeName, setCafeName] = useState('');
  const [profileErrs, setProfileErrs] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState('');

  useEffect(() => {
    if (resendSec <= 0) return;
    const t = window.setTimeout(() => setResendSec((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendSec]);

  const fullPhone = `${country.dial}${phoneDigits}`;

  const sendOtp = async () => {
    const err = validatePhone(phoneDigits, country);
    if (err) { setPhoneErr(err); return; }
    setPhoneErr(undefined);
    setBusy(true);
    setServerErr('');
    try {
      const r = await authApi.otpRequest(fullPhone);
      setDevCode(r.dev_code);
      setOtp('');
      setOtpErr('');
      setResendSec(30);
      setScreen('otp');
    } catch (e) {
      setServerErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const verifyOtp = async (overrideCode?: string) => {
    const code = overrideCode ?? otp;
    const v = validate(otpSchema, { code });
    if (!v.ok) {
      setOtpErr(v.errors.code);
      setShakeKey((k) => k + 1);
      return;
    }
    setBusy(true);
    setOtpErr('');
    setServerErr('');
    try {
      const res = await authApi.otpVerify(fullPhone, v.data.code);
      if (needsProfile(res)) {
        setSignupToken(res.signup_token);
        setScreen('profile');
      } else if (isSession(res)) {
        setRemember(true);
        setSession(res);
        onSuccess(res);
      }
    } catch (e) {
      setOtpErr((e as Error).message || 'Invalid OTP, please try again');
      setShakeKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  const finishProfile = async () => {
    const v = validate(profileSchema, { name: fullName, email: optEmail, cafeName });
    if (!v.ok) { setProfileErrs(v.errors); return; }
    setProfileErrs({});
    setBusy(true);
    setServerErr('');
    try {
      const s = await authApi.profileSetup({
        signup_token: signupToken,
        name: v.data.name,
        email: v.data.email || null,
        cafe_name: v.data.cafeName,
      });
      setRemember(true);
      setSession(s);
      onSuccess(s);
    } catch (e) {
      setServerErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#2B1B12] flex flex-col justify-between p-5 pb-8 max-w-md mx-auto view-enter">
      {/* Top bar */}
      <div className="flex items-center justify-between min-h-[44px]">
        {(screen !== 'welcome' || onBack) && (
          <button
            type="button"
            onClick={() => {
              setServerErr('');
              if (screen === 'phone') setScreen('welcome');
              else if (screen === 'otp') setScreen('phone');
              else if (screen === 'profile') setScreen('phone');
              else onBack?.();
            }}
            className="h-12 px-2 -ml-2 text-[14px] font-semibold text-[#6E1414]"
          >
            ← Back
          </button>
        )}
      </div>

      {/* Screen 1: Welcome / Entry */}
      {screen === 'welcome' && (
        <>
          <div className="my-auto py-8 text-center space-y-5">
            <img
              src="/urban-crave-logo.jpg"
              alt="Urban Crave"
              className="w-24 h-24 rounded-full border-4 border-[#B88635] object-cover mx-auto shadow-md"
            />
            <div className="space-y-2">
              <h1 className="font-serif text-[30px] font-bold tracking-tight">Urban Crave</h1>
              <p className="text-[15px] text-[#6B584C] max-w-xs mx-auto">
                Fast tableside billing, kitchen KOTs, and live cafe profits in your pocket.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setScreen('phone')}
              className="w-full h-12 rounded-xl bg-[#6E1414] active:bg-[#550E0E] text-white font-semibold text-[15px] flex items-center justify-center gap-2 shadow-sm"
            >
              <Phone className="w-4 h-4" />
              <span>Continue with Phone</span>
            </button>
            <button
              type="button"
              onClick={onSwitchToEmail}
              className="w-full h-12 rounded-xl border border-[#B88635] bg-white text-[#2B1B12] font-semibold text-[15px] flex items-center justify-center gap-2"
            >
              <Mail className="w-4 h-4 text-[#6E1414]" />
              <span>Continue with Email / Staff PIN</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <SocialButton
                provider="google"
                label="Google"
                onClick={() => (GOOGLE_CLIENT_ID ? onSwitchToEmail() : setServerErr('Configure VITE_GOOGLE_CLIENT_ID in .env for Google sign-in, or use Phone / Email.'))}
              />
              <SocialButton
                provider="apple"
                label="Apple"
                onClick={() => setServerErr('Apple Sign-In requires an Apple Developer Service ID; use Phone OTP or Email.')}
              />
            </div>
            {serverErr && <p role="alert" className="text-[12px] text-[#AD3030] text-center">{serverErr}</p>}
          </div>
        </>
      )}

      {/* Screen 2A: Phone Entry */}
      {screen === 'phone' && (
        <div className="my-auto space-y-5">
          <div className="space-y-1">
            <h1 className="font-serif text-[26px] font-bold">Enter your phone</h1>
            <p className="text-[14px] text-[#6B584C]">We&apos;ll send a 6-digit verification code.</p>
          </div>

          <div className="space-y-2">
            <div className="flex gap-2">
              <select
                aria-label="Country code"
                value={country.code}
                onChange={(e) => {
                  const found = COUNTRIES.find((c) => c.code === e.target.value) ?? COUNTRIES[0];
                  setCountry(found);
                  setPhoneErr(undefined);
                }}
                className="h-12 px-2.5 rounded-xl border border-[#E3D5BE] bg-white text-[14px] font-semibold"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.flag} {c.dial}</option>
                ))}
              </select>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                placeholder="98765 43210"
                value={phoneDigits}
                onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                onChange={(e) => {
                  setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, country.max));
                  setPhoneErr(undefined);
                }}
                onKeyDown={(e) => e.key === 'Enter' && sendOtp()}
                className={`flex-1 h-12 px-3.5 rounded-xl border bg-white text-[16px] font-medium tracking-wide focus:outline-none focus:ring-2 ${
                  phoneErr ? 'border-[#AD3030] focus:ring-[#AD3030]/30' : 'border-[#E3D5BE] focus:ring-[#6E1414]/25'
                }`}
              />
            </div>
            {phoneErr && <p role="alert" className="text-[12px] text-[#AD3030]">{phoneErr}</p>}
            {serverErr && <p role="alert" className="text-[12px] text-[#AD3030]">{serverErr}</p>}
          </div>

          <button
            type="button"
            disabled={busy || phoneDigits.length < country.min}
            onClick={sendOtp}
            className="w-full h-12 rounded-xl bg-[#6E1414] text-white font-semibold text-[15px] flex items-center justify-center gap-2 disabled:opacity-45"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{busy ? 'Sending OTP…' : 'Send OTP'}</span>
          </button>
        </div>
      )}

      {/* Screen 2B: 6-Digit OTP Verification */}
      {screen === 'otp' && (
        <div className="my-auto space-y-5">
          <div className="space-y-1">
            <h1 className="font-serif text-[26px] font-bold">Verify OTP</h1>
            <p className="text-[14px] text-[#6B584C]">
              Sent to <b>{fullPhone}</b>{' '}
              <button type="button" onClick={() => setScreen('phone')} className="text-[#6E1414] font-semibold underline ml-1">
                Edit number
              </button>
            </p>
          </div>

          {devCode && (
            <div className="p-2.5 rounded-xl bg-[#FFF2D1] border border-[#B88635]/40 text-[#825400] text-[12px] text-center">
              Dev OTP: <b className="tracking-widest font-mono text-[14px]">{devCode}</b>
            </div>
          )}

          <OtpBoxes value={otp} onChange={(v) => { setOtp(v); setOtpErr(''); }} onComplete={verifyOtp} error={otpErr} shakeKey={shakeKey} disabled={busy} />
          {serverErr && <p role="alert" className="text-[12px] text-[#AD3030] text-center">{serverErr}</p>}

          <button
            type="button"
            disabled={busy || otp.length < 6}
            onClick={() => verifyOtp()}
            className="w-full h-12 rounded-xl bg-[#6E1414] text-white font-semibold text-[15px] flex items-center justify-center gap-2 disabled:opacity-45"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{busy ? 'Verifying…' : 'Verify & Continue'}</span>
          </button>

          <div className="text-center">
            <button
              type="button"
              disabled={resendSec > 0 || busy}
              onClick={sendOtp}
              className="h-12 px-4 text-[13px] font-semibold text-[#6E1414] disabled:opacity-50"
            >
              {resendSec > 0 ? `Resend OTP in ${resendSec}s` : 'Resend OTP'}
            </button>
          </div>
        </div>
      )}

      {/* Screen 3: Profile Setup (New Mobile Users) */}
      {screen === 'profile' && (
        <div className="my-auto space-y-4">
          <div className="space-y-1">
            <h1 className="font-serif text-[26px] font-bold">Complete your profile</h1>
            <p className="text-[14px] text-[#6B584C]">One last step to set up your cafe POS.</p>
          </div>

          <AuthInput id="mp-name" label="Full name" value={fullName} onChange={setFullName} error={profileErrs.name} leftIcon={<UserIcon className="w-4 h-4" />} placeholder="Ravi Kumar" />
          <AuthInput id="mp-cafe" label="Cafe / Restaurant name (optional)" value={cafeName} onChange={setCafeName} error={profileErrs.cafeName} leftIcon={<Store className="w-4 h-4" />} placeholder="Ravi Cafe" />
          <AuthInput id="mp-email" label="Email (optional)" type="email" value={optEmail} onChange={setOptEmail} error={profileErrs.email} leftIcon={<Mail className="w-4 h-4" />} placeholder="ravi@example.com" />

          {serverErr && <p role="alert" className="text-[12px] text-[#AD3030]">{serverErr}</p>}

          <button
            type="button"
            disabled={busy || fullName.trim().length < 2}
            onClick={finishProfile}
            className="w-full h-12 rounded-xl bg-[#6E1414] text-white font-semibold text-[15px] flex items-center justify-center gap-2 disabled:opacity-45"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{busy ? 'Setting up…' : 'Start Using POS'}</span>
          </button>
        </div>
      )}

      <div />
    </div>
  );
}
