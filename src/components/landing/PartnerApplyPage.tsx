import { FormEvent, useState } from 'react';
import { ArrowLeft, Building2, CheckCircle2, Loader2, Mail, MapPin, Phone, Store, User as UserIcon } from 'lucide-react';
import { API_BASE } from '../../lib/backend';

export function PartnerApplyPage() {
  const [cafeName, setCafeName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [city, setCity] = useState('');
  const [tableCount, setTableCount] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/admin/applications`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cafe_name: cafeName.trim(),
          owner_name: ownerName.trim(),
          owner_email: ownerEmail.trim().toLowerCase(),
          owner_phone: ownerPhone.trim(),
          city: city.trim(),
          table_count: Number(tableCount) || 10,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data?.detail === 'string' ? data.detail : 'Unable to submit application. Please check your details.');
        return;
      }
      setSubmitted(true);
    } catch {
      setError('Unable to reach the server. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF6EC] text-[#2B1B12] flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:w-5/12 bg-gradient-to-br from-[#231815] via-[#4A1212] to-[#6E1414] text-white p-12 flex-col justify-between">
        <a href="#/" className="inline-flex items-center gap-3">
          <img
            src="/urban-crave-logo.jpg"
            alt="CravePOS"
            className="w-11 h-11 rounded-full object-cover ring-2 ring-white/30"
          />
          <div>
            <div className="font-serif text-xl font-bold leading-tight">CravePOS</div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-amber-200/80">
              Multi-Cafe Cloud POS &amp; Storefront
            </div>
          </div>
        </a>

        <div className="space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-amber-200 text-[12px] font-semibold uppercase tracking-wider">
            <Store className="w-3.5 h-3.5" />
            Partner Onboarding
          </span>
          <h1 className="font-serif text-4xl font-bold leading-tight">
            Launch your cafe&apos;s POS, Kitchen Display &amp; online menu in minutes.
          </h1>
          <p className="text-white/75 text-[15px] leading-relaxed max-w-md">
            Get your own isolated cafe workspace, shareable QR menu link, GST billing, live KDS, and staff PIN access for your counter and kitchen team.
          </p>
        </div>

        <div className="text-[12px] text-white/55">
          © 2026 CravePOS · Multi-Tenant Cafe Platform
        </div>
      </div>

      {/* Right Form */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-[#E3D5BE] shadow-sm p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <a
              href="#/"
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#6B584C] hover:text-[#6E1414]"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Home
            </a>
            <a
              href="#/login"
              className="text-[12px] font-bold text-[#6E1414] hover:underline"
            >
              Already a partner? Sign In
            </a>
          </div>

          {submitted ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-[#EAF5EE] text-[#256044] mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h2 className="font-serif text-2xl font-bold text-[#2B1B12]">Application Received!</h2>
              <p className="text-[14px] text-[#6B584C] max-w-sm mx-auto leading-relaxed">
                We&apos;ve received the request for <b>{cafeName}</b>. Once our team approves your cafe, you can sign in passwordlessly using <b>{ownerEmail}</b> (Email OTP or Google) at the Staff &amp; Owner Login page.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <a
                  href="#/login"
                  className="h-11 px-5 rounded-xl bg-[#6E1414] text-white text-[14px] font-bold inline-flex items-center hover:bg-[#550E0E]"
                >
                  Go to Partner Login
                </a>
                <a
                  href="#/"
                  className="h-11 px-5 rounded-xl border border-[#E3D5BE] text-[#2B1B12] text-[14px] font-semibold inline-flex items-center hover:bg-[#FAF6EC]"
                >
                  Back to Home
                </a>
              </div>
            </div>
          ) : (
            <>
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#2B1B12]">Register Your Cafe</h2>
                <p className="text-[13px] text-[#6B584C] mt-1">
                  Submit your cafe details below to get your dedicated POS workspace and online menu URL.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                      Cafe / Restaurant Name
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={cafeName}
                        onChange={(e) => setCafeName(e.target.value)}
                        placeholder="e.g. Roast &amp; Crumb Cafe"
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E3D5BE] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                      Owner Full Name
                    </label>
                    <div className="relative">
                      <UserIcon className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                        placeholder="Your name"
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E3D5BE] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                      Owner Email (For OTP Login)
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={ownerEmail}
                        onChange={(e) => setOwnerEmail(e.target.value)}
                        placeholder="owner@yourcafe.in"
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E3D5BE] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                      Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        required
                        value={ownerPhone}
                        onChange={(e) => setOwnerPhone(e.target.value)}
                        placeholder="+91 98765 43210"
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E3D5BE] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                      City
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-[#6B584C] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Bengaluru"
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E3D5BE] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414]"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-[12px] font-bold uppercase tracking-wider text-[#6B584C]">
                      Number of Tables
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={tableCount}
                      onChange={(e) => setTableCount(Number(e.target.value))}
                      className="w-full h-11 px-4 rounded-xl border border-[#E3D5BE] text-[14px] focus:outline-none focus:ring-2 focus:ring-[#6E1414]/30 focus:border-[#6E1414]"
                    />
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[13px] text-red-700 font-medium">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] disabled:opacity-60 text-white font-bold text-[15px] flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Submit Cafe Application</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
