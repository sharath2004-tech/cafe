import React from 'react';
import { Moon, Sun } from 'lucide-react';

interface AuthCardProps {
  title: string;
  subtitle?: string;
  dark: boolean;
  onToggleDark: () => void;
  onBack?: () => void;
  children: React.ReactNode;
}

/**
 * Split-screen layout on desktop (brand showcase left, form right)
 * and clean single-column card on mobile. Supports Light & Dark modes.
 */
export function AuthCard({ title, subtitle, dark, onToggleDark, onBack, children }: AuthCardProps) {
  return (
    <div className={dark ? 'dark' : ''}>
      <div className="min-h-screen flex bg-[#FAF6EE] dark:bg-[#14110F] text-[#2B1B12] dark:text-[#F5EFE6] transition-colors">
        {/* Desktop Left: Brand Showcase */}
        <aside
          className="hidden lg:flex lg:w-[46%] xl:w-[48%] flex-col justify-between p-12 text-white relative overflow-hidden"
          style={{
            background: 'linear-gradient(145deg, #6E1414 0%, #4A0D0D 55%, #2B1B12 100%)',
          }}
        >
          <div className="flex items-center gap-3 z-10">
            <img
              src="/urban-crave-logo.jpg"
              alt="Urban Crave"
              className="w-11 h-11 rounded-full border-2 border-[#D4AF63] object-cover"
            />
            <div>
              <div className="font-serif text-[22px] font-bold leading-none">Urban Crave</div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-[#D4AF63] mt-1">
                Hospitality OS
              </div>
            </div>
          </div>

          <div className="max-w-md space-y-4 z-10">
            <p className="font-serif text-[32px] leading-[1.2] font-semibold text-[#FAF6EE]">
              &ldquo;Every table, every KOT, and every rupee accounted for—before you lock the doors.&rdquo;
            </p>
            <p className="text-[14px] text-[#E3D5BE]/80">
              Built for Indian cafes &amp; restaurants with GST billing, offline-first thermal printing, and live P&amp;L.
            </p>
          </div>

          <div className="text-[12px] text-[#E3D5BE]/60 z-10">
            Urban Crave POS · Multi-Tenant Cloud
          </div>
        </aside>

        {/* Right / Mobile: Centered Form */}
        <main className="flex-1 flex flex-col justify-center items-center p-4 sm:p-8 relative">
          <div className="w-full max-w-[420px] flex items-center justify-between mb-6">
            {onBack ? (
              <button
                type="button"
                onClick={onBack}
                className="text-[13px] font-medium text-[#6B584C] dark:text-[#B8ADA1] hover:text-[#2B1B12] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414] rounded px-1.5 py-1"
              >
                ← Back
              </button>
            ) : (
              <div className="flex items-center gap-2 lg:hidden">
                <img
                  src="/urban-crave-logo.jpg"
                  alt="Urban Crave"
                  className="w-8 h-8 rounded-full border border-[#B88635] object-cover"
                />
                <span className="font-serif font-bold text-[17px]">Urban Crave</span>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="ml-auto h-10 w-10 rounded-lg border border-[#E3D5BE] dark:border-[#342B24] bg-white dark:bg-[#1F1A17] flex items-center justify-center text-[#6B584C] dark:text-[#D4AF63] hover:bg-[#F2E9D8] dark:hover:bg-[#2A231E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6E1414]"
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="w-full max-w-[420px] bg-white dark:bg-[#1C1714] rounded-2xl border border-[#E3D5BE] dark:border-[#342B24] p-6 sm:p-8 shadow-sm space-y-6">
            <div className="space-y-1">
              <h1 className="font-serif text-[24px] font-bold tracking-tight text-[#2B1B12] dark:text-[#FAF6EE]">
                {title}
              </h1>
              {subtitle && (
                <p className="text-[13px] text-[#6B584C] dark:text-[#B8ADA1]">{subtitle}</p>
              )}
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
