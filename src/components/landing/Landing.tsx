import { ArrowRight, LogOut } from 'lucide-react';
import { ActiveNav, Category, MenuItem, Order, RestaurantSettings, Shift } from '../../types';
import type { BackendSession } from '../../lib/backend';
import { DEFAULT_NAV_BY_ROLE, EffectiveRole, ROLE_LABELS } from '../../lib/roles';

interface LandingProps {
  orderHistory: Order[];
  orders: Order[];
  menuItems: MenuItem[];
  categories: Category[];
  shifts: Shift[];
  settings: RestaurantSettings;
  cloudSession: BackendSession | null;
  effectiveRole: EffectiveRole;
  onOpenCloudLogin: () => void;
  onLogoutCloud: () => void;
  onNavigate: (nav: ActiveNav) => void;
}

const FEATURES = [
  { icon: '⏱️', title: 'Pre-Order Ahead', desc: 'Place your order 15 minutes in advance and skip the line' },
  { icon: '🪑', title: 'Table Reservations', desc: 'Book your favorite table before you arrive' },
  { icon: '📍', title: 'Real-Time Tracking', desc: 'Track your order status from kitchen to table' },
  { icon: '☕', title: 'Premium Selection', desc: 'Handpicked coffee beans and fresh pastries daily' },
  { icon: '👨‍🍳', title: 'Expert Chefs', desc: 'Prepared by our talented culinary team' },
  { icon: '💬', title: 'Customer Support', desc: '24/7 support for all your dining needs' },
];

const SHOWCASE_MENU = [
  { name: 'Espresso', price: '₹120', desc: 'Rich and bold' },
  { name: 'Cappuccino', price: '₹180', desc: 'Smooth and creamy' },
  { name: 'Latte', price: '₹200', desc: 'Silky milk foam' },
  { name: 'Croissant', price: '₹150', desc: 'Buttery and flaky' },
  { name: 'Pastries', price: '₹90', desc: 'Fresh daily' },
  { name: 'Sandwich', price: '₹280', desc: 'Premium ingredients' },
];

export function Landing({
  menuItems,
  cloudSession,
  effectiveRole,
  onOpenCloudLogin,
  onLogoutCloud,
  onNavigate,
}: LandingProps) {
  const primaryNav = DEFAULT_NAV_BY_ROLE[effectiveRole];

  const liveMenu = menuItems.filter((m) => !m.archived && m.available).slice(0, 6);

  return (
    <div className="min-h-screen bg-[#FAF6EC] text-[#2B1B12] font-sans antialiased overflow-x-hidden">
      {/* Sticky Top Navbar */}
      <nav className="sticky top-0 left-0 right-0 z-50 bg-[#FAF6EC]/85 backdrop-blur-md border-b border-[#E3D5BE]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <a href="#/" className="flex items-center gap-2.5 shrink-0">
            <img
              src="/urban-crave-logo.jpg"
              alt="Urban Crave - The Kitchen"
              className="w-10 h-10 rounded-full object-cover ring-2 ring-[#6E1414]/40"
            />
            <span className="font-serif font-bold text-[18px] sm:text-[20px] text-[#6E1414] whitespace-nowrap">
              Urban Crave
            </span>
          </a>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {cloudSession ? (
              <>
                <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full bg-[#FDF4E7] border border-[#E3D5BE] text-[12px] font-semibold text-[#6E1414]">
                  {cloudSession.name} · {ROLE_LABELS[effectiveRole]}
                </span>
                <button
                  type="button"
                  onClick={onLogoutCloud}
                  className="h-9 px-3 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-medium text-[#6B584C] hover:text-[#2B1B12] flex items-center gap-1.5 whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(primaryNav)}
                  className="h-9 px-4 rounded-lg bg-[#6E1414] hover:bg-[#550E0E] text-white text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>Open POS</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenCloudLogin}
                  className="h-9 px-3.5 rounded-lg text-[14px] font-medium text-[#2B1B12] hover:bg-[#F2E9D8] transition-colors whitespace-nowrap"
                >
                  Login
                </button>
                <a
                  href="#/auth/signup"
                  className="h-9 px-4 rounded-lg bg-[#6E1414] hover:bg-[#550E0E] text-white text-[14px] font-semibold inline-flex items-center justify-center transition-colors whitespace-nowrap"
                >
                  Sign Up
                </a>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="min-h-[calc(100vh-4rem)] flex items-center justify-center relative py-14 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl w-full mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6 text-center lg:text-left">
            <div className="space-y-2">
              <p className="text-[14px] uppercase tracking-[0.18em] font-semibold text-[#B88635]">
                Welcome to
              </p>
              <h1 className="font-serif text-5xl md:text-6xl font-bold text-[#2B1B12] leading-tight">
                Urban <span className="text-[#6E1414]">Crave</span>
              </h1>
            </div>

            <p className="text-[16px] sm:text-[18px] text-[#6B584C] leading-relaxed max-w-xl mx-auto lg:mx-0">
              Experience premium dining with seamless ordering, table reservations, and real-time order tracking.
              Savor the best of Continental, Italian &amp; Chinese cuisine with our modern kitchen management system.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
              <button
                type="button"
                onClick={() => onNavigate(primaryNav)}
                className="h-12 px-6 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] text-white font-semibold text-[15px] inline-flex items-center gap-2 shadow-sm transition-colors"
              >
                <span>Order Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#/auth/signup"
                className="h-12 px-6 rounded-xl border border-[#B88635] bg-white hover:bg-[#FDF4E7] text-[#2B1B12] font-semibold text-[15px] inline-flex items-center transition-colors"
              >
                Join as Chef
              </a>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 max-w-md mx-auto lg:mx-0 border-t border-[#E3D5BE]">
              <div>
                <div className="font-serif text-[26px] font-bold text-[#6E1414]">500+</div>
                <div className="text-[12px] text-[#6B584C]">Daily Orders</div>
              </div>
              <div>
                <div className="font-serif text-[26px] font-bold text-[#6E1414]">50+</div>
                <div className="text-[12px] text-[#6B584C]">Menu Items</div>
              </div>
              <div>
                <div className="font-serif text-[26px] font-bold text-[#6E1414]">4.9★</div>
                <div className="text-[12px] text-[#6B584C]">Customer Rating</div>
              </div>
            </div>
          </div>

          <div className="flex justify-center">
            <div className="w-full max-w-md bg-white rounded-3xl border border-[#E3D5BE] p-8 shadow-sm text-center space-y-5">
              <img
                src="/urban-crave-logo.jpg"
                alt="Urban Crave"
                className="w-32 h-32 rounded-full object-cover mx-auto ring-4 ring-[#B88635]/40 shadow"
              />
              <div>
                <h2 className="font-serif text-[26px] font-bold text-[#2B1B12]">The Kitchen</h2>
                <p className="text-[13px] uppercase tracking-[0.16em] text-[#B88635] font-semibold mt-1">
                  Continental · Italian · Chinese
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-left pt-2">
                <div className="p-3.5 rounded-xl bg-[#FAF6EC] border border-[#E3D5BE]">
                  <div className="text-[11px] uppercase font-semibold text-[#6B584C]">Billing</div>
                  <div className="text-[14px] font-bold mt-0.5">GST &amp; UPI QR</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAF6EC] border border-[#E3D5BE]">
                  <div className="text-[11px] uppercase font-semibold text-[#6B584C]">Kitchen</div>
                  <div className="text-[14px] font-bold mt-0.5">Live KDS &amp; KOT</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section id="features" className="py-20 px-4 sm:px-6 lg:px-8 bg-white/60 border-y border-[#E3D5BE]">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#2B1B12] mb-3">Why Choose Us</h2>
            <p className="text-[16px] text-[#6B584C]">Experience the future of cafe management</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {FEATURES.map((f) => (
              <div
                key={f.title}
                className="bg-white rounded-2xl border border-[#E3D5BE] p-6 hover:shadow-md transition-shadow"
              >
                <div className="text-3xl mb-3">{f.icon}</div>
                <h3 className="text-xl font-bold text-[#2B1B12] mb-2">{f.title}</h3>
                <p className="text-[14px] text-[#6B584C] leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Our Menu */}
      <section id="menu-showcase" className="py-20 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#2B1B12] mb-3">Our Menu</h2>
            <p className="text-[16px] text-[#6B584C]">Carefully curated selection of premium items</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {(liveMenu.length > 0
              ? liveMenu.map((m) => ({ name: m.name, price: `₹${(m.priceCents / 100).toFixed(0)}`, desc: m.description || 'Freshly prepared' }))
              : SHOWCASE_MENU
            ).map((item) => (
              <div
                key={item.name}
                className="bg-white rounded-2xl border border-[#E3D5BE] p-6 flex items-center justify-between gap-4 hover:border-[#B88635] transition-colors"
              >
                <div>
                  <h3 className="text-lg font-bold text-[#2B1B12]">{item.name}</h3>
                  <p className="text-[13px] text-[#6B584C] mt-0.5">{item.desc}</p>
                </div>
                <span className="font-serif text-xl font-bold text-[#6E1414] shrink-0">{item.price}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Ready to Order CTA */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-[#6E1414] text-white">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <h2 className="font-serif text-3xl sm:text-4xl font-bold">Ready to Order?</h2>
          <p className="text-[16px] text-[#FAF6EC]/85 max-w-xl mx-auto">
            Join thousands of happy customers enjoying premium cafe experience
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate(primaryNav)}
              className="h-12 px-6 rounded-xl bg-white text-[#6E1414] font-semibold text-[15px] hover:bg-[#FAF6EC] transition-colors"
            >
              Get Started
            </button>
            <a
              href="#features"
              className="h-12 px-6 rounded-xl border border-white/40 text-white font-semibold text-[15px] inline-flex items-center hover:bg-white/10 transition-colors"
            >
              Learn More
            </a>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E3D5BE] py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-[14px]">
          <div className="space-y-2">
            <div className="font-serif text-lg font-bold text-[#6E1414]">Urban Crave</div>
            <p className="text-[#6B584C] text-[13px]">The Kitchen — Continental · Italian · Chinese</p>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-[#2B1B12]">Quick Links</div>
            <ul className="space-y-1 text-[#6B584C]">
              <li><a href="#features" className="hover:underline">About</a></li>
              <li><a href="#menu-showcase" className="hover:underline">Menu</a></li>
              <li><a href="#/auth/login" className="hover:underline">Staff Login</a></li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-[#2B1B12]">Support</div>
            <ul className="space-y-1 text-[#6B584C]">
              <li><a href="#features" className="hover:underline">Help Center</a></li>
              <li><a href="#features" className="hover:underline">FAQ</a></li>
              <li><a href="#/super-admin" className="hover:underline">Platform Super-Admin</a></li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-[#2B1B12]">Legal</div>
            <ul className="space-y-1 text-[#6B584C]">
              <li>Privacy</li>
              <li>Terms</li>
              <li>Cookies</li>
            </ul>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-[#E3D5BE] text-center text-[12px] text-[#6B584C]">
          © 2026 Urban Crave - The Kitchen. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
