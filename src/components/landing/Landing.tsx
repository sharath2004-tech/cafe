import { useCallback, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Flame, LogOut, Sparkles, UtensilsCrossed } from 'lucide-react';
import { ActiveNav, Category, MenuItem, Order, RestaurantSettings, Shift } from '../../types';
import type { BackendSession } from '../../lib/backend';
import { DEFAULT_NAV_BY_ROLE, EffectiveRole, ROLE_LABELS } from '../../lib/roles';
import { addSlugToStorefrontCart, setPendingCartItem, slugifyItemName } from '../../lib/storefrontCart';
import { MenuScrollShowcase, MenuShowcaseItem } from './MenuScrollShowcase';
import { OrderDialog, QuickOrderDish } from './OrderDialog';
import { PizzaTraveler } from './PizzaTraveler';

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

const INGREDIENTS = [
  {
    title: '72-Hour Fermented Crust',
    tag: '01 · CRUST',
    desc: 'Cold-proofed Italian Tipo 00 flour hand-stretched for an airy, blistered cornicione.',
    pos: 'md:col-start-1 md:row-start-1',
  },
  {
    title: 'San Marzano Tomato Sauce',
    tag: '02 · SAUCE',
    desc: 'Crushed sun-ripened plum tomatoes seasoned simply with sea salt and cold-pressed olive oil.',
    pos: 'md:col-start-3 md:row-start-1',
  },
  {
    title: 'Fior di Latte & Burrata',
    tag: '03 · CHEESE',
    desc: 'Pulled fresh every morning for a delicate, milky melt at 480°C oven heat.',
    pos: 'md:col-start-1 md:row-start-2',
  },
  {
    title: 'Garden Basil & Truffle',
    tag: '04 · TOPPINGS',
    desc: 'Finished out of the fire with sweet aromatic basil leaves and extra-virgin drizzle.',
    pos: 'md:col-start-3 md:row-start-2',
  },
];

const SHOWCASE_MENU = [
  { name: 'Wood-Fired Margherita', price: '₹360', desc: 'San Marzano tomato, fior di latte, fresh basil' },
  { name: 'Truffle Burrata Pie', price: '₹490', desc: 'Creamy burrata, black truffle oil, cracked pepper' },
  { name: 'Smoky Peri-Peri Paneer', price: '₹420', desc: 'Charred cottage cheese, pickled jalapeños, red onion' },
  { name: 'Artisan Cappuccino', price: '₹180', desc: 'Double-shot estate espresso, velvety microfoam' },
  { name: 'Herb Garlic Focaccia', price: '₹240', desc: 'Sea salt, rosemary, extra virgin olive oil dip' },
  { name: 'Classic Tiramisu', price: '₹260', desc: 'Espresso-soaked savoiardi, whipped mascarpone' },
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
  const [orderOpen, setOrderOpen] = useState(false);
  const [selectedDish] = useState<QuickOrderDish | null>(null);
  const [showcasePinned, setShowcasePinned] = useState(false);
  const showcaseContainerRef = useRef<HTMLDivElement | null>(null);
  const liveMenu = menuItems.filter((m) => !m.archived && m.available).slice(0, 6);

  const handleOrderNow = useCallback(
    (itemSlug?: string) => {
      const slug = (itemSlug || '').trim();
      if (!slug) {
        window.location.hash = cloudSession ? '#/menu' : '#/login?redirect=/menu';
        return;
      }
      if (!cloudSession) {
        setPendingCartItem(slug);
        window.location.hash = `#/login?redirect=/menu&add=${encodeURIComponent(slug)}`;
        return;
      }
      addSlugToStorefrontCart(slug);
      window.location.hash = '#/menu?cart=open';
    },
    [cloudSession]
  );

  const handleOrderShowcaseItem = useCallback(
    (item: MenuShowcaseItem) => {
      handleOrderNow(item.id);
    },
    [handleOrderNow]
  );

  const handleViewMenu = useCallback(() => {
    window.location.hash = '#/menu';
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF6EC] text-[#2B1B12] font-sans antialiased overflow-x-clip relative">
      {/* Global Scroll-Choreographed Traveling Pizza (md+ only, hands off cleanly to MenuScrollShowcase) */}
      <PizzaTraveler
        showcaseContainerRef={showcaseContainerRef}
        hiddenDuringShowcase={showcasePinned}
      />

      {/* Sticky Top Navbar */}
      <nav className="sticky top-0 left-0 right-0 z-40 bg-[#FAF6EC]/85 backdrop-blur-md border-b border-[#E3D5BE]">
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

          <div className="hidden md:flex items-center gap-6 text-[14px] font-medium text-[#6B584C]">
            <a href="#story" className="hover:text-[#6E1414] transition-colors">Story</a>
            <a href="#signature-showcase" className="hover:text-[#6E1414] transition-colors">Signatures</a>
            <a href="#craft" className="hover:text-[#6E1414] transition-colors">Ingredients</a>
            <a href="#menu-deals" className="hover:text-[#6E1414] transition-colors">Menu</a>
          </div>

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
                  onClick={() => {
                    if (cloudSession.role === 'CUSTOMER') {
                      window.location.hash = '#/menu';
                    } else if (cloudSession.role === 'SUPER_ADMIN') {
                      window.location.hash = '#/super-admin';
                    } else {
                      onNavigate(primaryNav);
                    }
                  }}
                  className="h-9 px-4 rounded-lg bg-[#6E1414] hover:bg-[#550E0E] text-white text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span>{cloudSession.role === 'CUSTOMER' ? 'Full Menu' : 'Open POS'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <>
                <a
                  href="#/login"
                  className="h-9 px-3.5 rounded-lg text-[14px] font-medium text-[#2B1B12] hover:bg-[#F2E9D8] inline-flex items-center transition-colors whitespace-nowrap"
                >
                  Login
                </a>
                <a
                  href="#/login?mode=signup"
                  className="h-9 px-4 rounded-lg bg-[#6E1414] hover:bg-[#550E0E] text-white text-[14px] font-semibold inline-flex items-center justify-center transition-colors whitespace-nowrap"
                >
                  Sign Up
                </a>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* SECTION 1 (0% – 18%): HERO — Pizza sits large on the RIGHT on md+, inline on mobile */}
      <section className="min-h-[92vh] flex items-center relative py-14 px-4 sm:px-6 lg:px-8 z-10">
        <div className="max-w-7xl w-full mx-auto grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-6 space-y-6 text-center md:text-left">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E3D5BE] text-[12px] font-semibold uppercase tracking-[0.14em] text-[#6E1414]">
              <Flame className="w-3.5 h-3.5 text-[#B88635]" />
              <span>Wood-Fired · 480°C Stone Oven</span>
            </div>

            <h1 className="font-serif text-5xl sm:text-6xl font-bold text-[#2B1B12] leading-[1.08]">
              Crafted in Fire.
              <br />
              Served at <span className="text-[#6E1414]">Urban Crave.</span>
            </h1>

            <p className="text-[16px] sm:text-[18px] text-[#6B584C] leading-relaxed max-w-xl mx-auto md:mx-0">
              Hand-stretched 72-hour dough, Continental &amp; Italian classics, and a lightning-fast kitchen POS built for every table.
            </p>

            {/* Mobile Hero Pizza spacer (fixed PizzaTraveler floats here and travels on scroll) */}
            <div className="md:hidden h-[220px]" aria-hidden="true" />

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-3">
              <button
                type="button"
                onClick={() => handleOrderNow()}
                className="h-12 px-6 rounded-xl bg-[#6E1414] hover:bg-[#550E0E] text-white font-semibold text-[15px] inline-flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <span>Order Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate(primaryNav)}
                className="h-12 px-6 rounded-xl border border-[#B88635] bg-white hover:bg-[#FDF4E7] text-[#2B1B12] font-semibold text-[15px] inline-flex items-center gap-2 transition-colors"
              >
                <UtensilsCrossed className="w-4 h-4 text-[#6E1414]" />
                <span>Open POS Register</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 max-w-md mx-auto md:mx-0 border-t border-[#E3D5BE]">
              <div>
                <div className="font-serif text-[26px] font-bold text-[#6E1414]">500+</div>
                <div className="text-[12px] text-[#6B584C]">Daily Orders</div>
              </div>
              <div>
                <div className="font-serif text-[26px] font-bold text-[#6E1414]">90s</div>
                <div className="text-[12px] text-[#6B584C]">Wood-Fire Bake</div>
              </div>
              <div>
                <div className="font-serif text-[26px] font-bold text-[#6E1414]">4.9★</div>
                <div className="text-[12px] text-[#6B584C]">Guest Rating</div>
              </div>
            </div>
          </div>

          {/* Right spacer column on md+ where PizzaTraveler floats */}
          <div className="hidden md:block md:col-span-6 h-[420px]" aria-hidden="true" />
        </div>
      </section>

      {/* SECTION 2 (18% – 38%): STORY / ABOUT — Pizza glides to LEFT, text on RIGHT */}
      <section id="story" className="min-h-[85vh] flex items-center py-20 px-4 sm:px-6 lg:px-8 bg-white/60 border-y border-[#E3D5BE] relative z-10">
        <div className="max-w-7xl w-full mx-auto grid grid-cols-1 md:grid-cols-12 gap-10 items-center">
          {/* Left spacer column on md+ for PizzaTraveler */}
          <div className="hidden md:block md:col-span-6 h-[380px]" aria-hidden="true" />

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.5 }}
            className="md:col-span-6 space-y-5"
          >
            <span className="text-[12px] font-bold uppercase tracking-[0.18em] text-[#B88635]">
              Our Story · The Kitchen
            </span>
            <h2 className="font-serif text-3xl sm:text-5xl font-bold text-[#2B1B12] leading-tight">
              Slow fermentation meets <span className="text-[#6E1414]">live kitchen speed.</span>
            </h2>
            <p className="text-[16px] text-[#6B584C] leading-relaxed">
              Every dough ball rests for 72 hours before hitting our hand-built stone deck. While the crust blisters in ninety seconds, our unified POS, KDS, and table-QR ordering keep your dining floor effortless from first tap to final bill.
            </p>
            <div className="grid grid-cols-2 gap-4 pt-2">
              <div className="p-4 rounded-2xl bg-[#FAF6EC] border border-[#E3D5BE]">
                <div className="font-serif text-[22px] font-bold text-[#6E1414]">72 hrs</div>
                <div className="text-[13px] text-[#6B584C]">Cold-fermented dough</div>
              </div>
              <div className="p-4 rounded-2xl bg-[#FAF6EC] border border-[#E3D5BE]">
                <div className="font-serif text-[22px] font-bold text-[#6E1414]">3-Click</div>
                <div className="text-[13px] text-[#6B584C]">POS billing &amp; instant KOT</div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* SECTION 2.5: PINNED SCROLL-DRIVEN MENU SHOWCASE (5 signature dishes, left-side handoff) */}
      <MenuScrollShowcase
        containerRef={showcaseContainerRef}
        onActiveChange={setShowcasePinned}
        onOrderItem={handleOrderShowcaseItem}
        onViewMenu={handleViewMenu}
      />

      {/* SECTION 3 (38% – 58%): INGREDIENTS / CRAFT — Pizza centered, 4 callout cards around it */}
      <section id="craft" className="min-h-[92vh] flex items-center py-20 px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="max-w-7xl w-full mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto">
            <span className="text-[12px] font-bold uppercase tracking-[0.18em] text-[#B88635]">
              Anatomy of Perfection
            </span>
            <h2 className="font-serif text-3xl sm:text-5xl font-bold text-[#2B1B12] mt-2">
              Four elements. Zero shortcuts.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 md:grid-rows-2 gap-6 items-center">
            {INGREDIENTS.map((item, idx) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.45, delay: idx * 0.08 }}
                className={`${item.pos} bg-white/95 backdrop-blur-sm rounded-2xl border border-[#E3D5BE] p-6 shadow-sm space-y-2 relative z-30`}
              >
                <div className="text-[11px] font-bold tracking-[0.16em] text-[#6E1414]">{item.tag}</div>
                <h3 className="font-serif text-[20px] font-bold text-[#2B1B12]">{item.title}</h3>
                <p className="text-[14px] text-[#6B584C] leading-relaxed">{item.desc}</p>
              </motion.div>
            ))}

            {/* Center column reserved on md+ for the centered traveling pizza */}
            <div className="hidden md:block md:col-start-2 md:row-start-1 md:row-span-2 h-[380px]" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* SECTION 4 (58% – 82%): MENU / DEALS — Pizza docks at right edge so cards remain 100% clickable */}
      <section id="menu-deals" className="min-h-[85vh] flex items-center py-20 px-4 sm:px-6 lg:px-8 bg-white/60 border-y border-[#E3D5BE] relative z-30">
        <div className="max-w-7xl w-full mx-auto">
          <div className="max-w-2xl mb-10">
            <span className="text-[12px] font-bold uppercase tracking-[0.18em] text-[#B88635]">
              Our Menu &amp; Combos
            </span>
            <h2 className="font-serif text-3xl sm:text-5xl font-bold text-[#2B1B12] mt-2">
              Fresh from the stone oven
            </h2>
            <p className="text-[15px] text-[#6B584C] mt-2">
              Tap any dish to customize &amp; quick-order, or launch the full POS register.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 md:pr-24 lg:pr-32">
            {(liveMenu.length > 0
              ? liveMenu.map((m) => ({
                  name: m.name,
                  price: `₹${(m.priceCents / 100).toFixed(0)}`,
                  desc: m.description || 'Freshly prepared to order',
                }))
              : SHOWCASE_MENU
            ).map((item) => (
              <button
                key={item.name}
                type="button"
                onClick={() => handleOrderNow(slugifyItemName(item.name))}
                className="text-left bg-white rounded-2xl border border-[#E3D5BE] p-5 flex flex-col justify-between gap-4 hover:border-[#6E1414] hover:shadow-md transition-all cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-serif text-[18px] font-bold text-[#2B1B12]">{item.name}</h3>
                    <span className="font-serif text-[18px] font-bold text-[#6E1414] shrink-0">{item.price}</span>
                  </div>
                  <p className="text-[13px] text-[#6B584C] mt-1.5 leading-relaxed">{item.desc}</p>
                </div>
                <span className="text-[12px] font-semibold text-[#6E1414] inline-flex items-center gap-1">
                  Customize &amp; Order <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 5 (82% – 100%): ORDER CTA BANNER — Pizza glides beside Order Now */}
      <section className="py-24 px-4 sm:px-6 lg:px-8 bg-[#6E1414] text-white relative z-10">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-7 space-y-5 relative z-30">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-[#D4AF63] text-[12px] font-semibold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Hot &amp; Ready in 15 Minutes</span>
            </div>
            <h2 className="font-serif text-4xl sm:text-5xl font-bold leading-tight">
              Hungry? Fire up your order now.
            </h2>
            <p className="text-[16px] text-[#FAF6EC]/85 max-w-lg">
              Customize your wood-fired pizza in seconds or sign in to run your dining floor, KDS, and cloud billing.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleOrderNow()}
                className="h-12 px-7 rounded-xl bg-white text-[#6E1414] font-bold text-[15px] hover:bg-[#FAF6EC] inline-flex items-center gap-2 shadow-md transition-colors cursor-pointer"
              >
                <span>Order Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#/login"
                className="h-12 px-6 rounded-xl border border-white/40 text-white font-semibold text-[15px] inline-flex items-center hover:bg-white/10 transition-colors"
              >
                Staff &amp; Owner Login
              </a>
            </div>
          </div>
          <div className="hidden md:block md:col-span-5 h-[260px]" aria-hidden="true" />
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-white border-t border-[#E3D5BE] py-12 px-4 sm:px-6 lg:px-8 relative z-30">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-[14px]">
          <div className="space-y-2">
            <div className="font-serif text-lg font-bold text-[#6E1414]">Urban Crave</div>
            <p className="text-[#6B584C] text-[13px]">The Kitchen — Continental · Italian · Chinese</p>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-[#2B1B12]">Quick Links</div>
            <ul className="space-y-1 text-[#6B584C]">
              <li><a href="#story" className="hover:underline">Our Story</a></li>
              <li><a href="#craft" className="hover:underline">Ingredients</a></li>
              <li><a href="#menu-deals" className="hover:underline">Menu</a></li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-[#2B1B12]">For Cafes &amp; Staff</div>
            <ul className="space-y-1 text-[#6B584C]">
              <li><a href="#/login" className="hover:underline">Staff &amp; Owner Login</a></li>
              <li><a href="#/partner" className="hover:underline font-medium text-[#6E1414]">Register Your Cafe</a></li>
              <li><a href="#/menu" className="hover:underline">Full Online Menu</a></li>
            </ul>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-[#2B1B12]">Legal</div>
            <ul className="space-y-1 text-[#6B584C]">
              <li><a href="#/privacy" className="hover:underline">Privacy</a></li>
              <li><a href="#/terms" className="hover:underline">Terms</a></li>
              <li><a href="#/cookies" className="hover:underline">Cookies</a></li>
            </ul>
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-[#E3D5BE] text-center text-[12px] text-[#6B584C]">
          © 2026 Urban Crave - The Kitchen. All rights reserved.
        </div>
      </footer>

      <OrderDialog
        open={orderOpen}
        initialDish={selectedDish}
        onClose={() => setOrderOpen(false)}
        onProceedToPos={() => onNavigate(primaryNav)}
      />
    </div>
  );
}
