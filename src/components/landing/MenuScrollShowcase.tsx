import { FC, RefObject, useEffect, useState } from 'react';
import {
  AnimatePresence,
  motion,
  MotionValue,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { ArrowRight, Sparkles, UtensilsCrossed } from 'lucide-react';

export interface MenuShowcaseItem {
  id: string;
  step: string;
  category: string;
  title: string;
  price: number;
  priceLabel: string;
  tagline: string;
  image: string;
  bgColor: string;
  watermark: string;
  floatingAssets: string[];
}

/**
 * Easy-to-edit showcase menu array.
 * Update prices, titles, taglines, or image paths here.
 */
export const MENU_SHOWCASE_ITEMS: MenuShowcaseItem[] = [
  {
    id: 'wood-fired-pizza',
    step: '01',
    category: "Chef's Signature",
    title: 'Wood-Fired Pepperoni Pizza',
    price: 349,
    priceLabel: '₹349',
    tagline:
      'Hand-stretched sourdough crust, blistered in our wood-fired oven with bubbling mozzarella.',
    image: '/images/full-pizza.webp',
    bgColor: '#231815',
    watermark: 'PIZZA',
    floatingAssets: ['/images/float-basil.svg'],
  },
  {
    id: 'classic-smash-burger',
    step: '02',
    category: 'House Smash',
    title: 'Classic Cafe Smash Burger',
    price: 229,
    priceLabel: '₹229',
    tagline:
      'Toasted brioche bun, double-seared patty, melted cheddar, and house smoky sauce.',
    image: '/images/burger.webp',
    bgColor: '#8C2D19',
    watermark: 'BURGER',
    floatingAssets: ['/images/float-basil.svg', '/images/float-fry.svg'],
  },
  {
    id: 'peri-peri-fries',
    step: '03',
    category: 'Crispy Sides',
    title: 'Crispy Peri-Peri French Fries',
    price: 149,
    priceLabel: '₹149',
    tagline:
      'Golden double-fried shoestring fries tossed in flaky sea salt and signature herbs.',
    image: '/images/fries.webp',
    bgColor: '#B87B14',
    watermark: 'FRIES',
    floatingAssets: ['/images/float-fry.svg'],
  },
  {
    id: 'wok-fried-rice',
    step: '04',
    category: 'Wok Special',
    title: 'Wok-Tossed Veg Fried Rice',
    price: 219,
    priceLabel: '₹219',
    tagline:
      'High-flame wok-tossed aromatic rice with crunchy bell peppers and fresh spring onions.',
    image: '/images/fried-rice.webp',
    bgColor: '#1F3A2E',
    watermark: 'FRIED RICE',
    floatingAssets: ['/images/float-scallion.svg'],
  },
  {
    id: 'hakka-noodles',
    step: '05',
    category: 'Street Classic',
    title: 'Street-Style Hakka Noodles',
    price: 209,
    priceLabel: '₹209',
    tagline:
      'Smoky, glossy stir-fried noodles tossed with julienned veggies, garlic, and sesame.',
    image: '/images/noodles.webp',
    bgColor: '#7A1C1C',
    watermark: 'NOODLES',
    floatingAssets: ['/images/float-scallion.svg'],
  },
];

interface MenuScrollShowcaseProps {
  containerRef: RefObject<HTMLDivElement | null>;
  onActiveChange?: (isPinnedActive: boolean) => void;
  onOrderItem: (item: MenuShowcaseItem) => void;
  onViewMenu: () => void;
}

const SLIDE_CENTERS = [0, 0.25, 0.5, 0.75, 1];

interface DishLayerProps {
  item: MenuShowcaseItem;
  index: number;
  progress: MotionValue<number>;
}

/**
 * Individual dish layer with curved arc entrance/exit, scale, and subtle rotation.
 * Slide 0 starts docked cleanly at center (0, 0, scale 1, rotate 0) so PizzaTraveler
 * hands off with zero jump or double-pizza overlap.
 */
const DishLayer: FC<DishLayerProps> = ({ item, index, progress }) => {
  const center = SLIDE_CENTERS[index];
  const prev = center - 0.25;
  const next = center + 0.25;

  const isFirst = index === 0;
  const isLast = index === MENU_SHOWCASE_ITEMS.length - 1;

  const opacity = useTransform(
    progress,
    isFirst
      ? [0, 0.14, 0.24]
      : isLast
        ? [0.76, 0.86, 1]
        : [prev + 0.01, center - 0.09, center, center + 0.09, next - 0.01],
    isFirst
      ? [1, 1, 0]
      : isLast
        ? [0, 1, 1]
        : [0, 1, 1, 1, 0]
  );

  const scale = useTransform(
    progress,
    isFirst ? [0, 0.25] : isLast ? [0.75, 1] : [prev, center, next],
    isFirst ? [1, 0.78] : isLast ? [0.78, 1] : [0.78, 1, 0.78]
  );

  const y = useTransform(
    progress,
    isFirst ? [0, 0.25] : isLast ? [0.75, 1] : [prev, center, next],
    isFirst ? [0, -76] : isLast ? [76, 0] : [76, 0, -76]
  );

  // Curved arc offset horizontally as dishes sweep in/out
  const x = useTransform(
    progress,
    isFirst ? [0, 0.25] : isLast ? [0.75, 1] : [prev, center, next],
    isFirst ? [0, -34] : isLast ? [-34, 0] : [-34, 0, -34]
  );

  const rotate = useTransform(
    progress,
    isFirst ? [0, 0.25] : isLast ? [0.75, 1] : [prev, center, next],
    isFirst ? [0, 15] : isLast ? [-15, 0] : [-15, 0, 15]
  );

  return (
    <motion.div
      style={{ opacity, scale, x, y, rotate, willChange: 'transform, opacity' }}
      className="absolute inset-0 flex items-center justify-center pointer-events-none"
    >
      <img
        src={item.image}
        alt={item.title}
        loading="eager"
        decoding="async"
        className="w-[86%] h-[86%] sm:w-[90%] sm:h-[90%] object-contain drop-shadow-[0_28px_36px_rgba(0,0,0,0.45)] select-none"
      />
    </motion.div>
  );
}

export function MenuScrollShowcase({
  containerRef,
  onActiveChange,
  onOrderItem,
  onViewMenu,
}: MenuScrollShowcaseProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 75,
    damping: 24,
    mass: 0.45,
  });

  // Smooth full-screen background color interpolation across the 5 stops
  const backgroundColor = useTransform(
    smoothProgress,
    SLIDE_CENTERS,
    MENU_SHOWCASE_ITEMS.map((item) => item.bgColor)
  );

  // Giant background watermark horizontal drift
  const watermarkX = useTransform(smoothProgress, [0, 1], ['8%', '-14%']);

  // Floating ingredient parallax orbits (different depths & rotations)
  const float1Y = useTransform(smoothProgress, [0, 1], [36, -90]);
  const float1Rot = useTransform(smoothProgress, [0, 1], [-18, 42]);

  const float2Y = useTransform(smoothProgress, [0, 1], [-28, 86]);
  const float2Rot = useTransform(smoothProgress, [0, 1], [22, -48]);

  const float3Y = useTransform(smoothProgress, [0, 1], [54, -64]);
  const float3Rot = useTransform(smoothProgress, [0, 1], [-30, 55]);

  const float4Y = useTransform(smoothProgress, [0, 1], [-48, 60]);
  const float4Rot = useTransform(smoothProgress, [0, 1], [10, -65]);

  const float5Y = useTransform(smoothProgress, [0, 1], [24, -74]);
  const float5Rot = useTransform(smoothProgress, [0, 1], [35, -25]);

  // Sync active slide index & notify PizzaTraveler handoff state
  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    const isPinned = latest > 0.01 && latest < 0.99;
    onActiveChange?.(isPinned);

    const idx = Math.min(
      MENU_SHOWCASE_ITEMS.length - 1,
      Math.max(0, Math.floor(latest * MENU_SHOWCASE_ITEMS.length))
    );
    setActiveIndex((prev) => (prev === idx ? prev : idx));
  });

  useEffect(() => {
    return () => {
      onActiveChange?.(false);
    };
  }, [onActiveChange]);

  const activeItem = MENU_SHOWCASE_ITEMS[activeIndex];
  const primaryFloat = activeItem.floatingAssets[0];
  const secondaryFloat = activeItem.floatingAssets[1] ?? activeItem.floatingAssets[0];

  const scrollToSlide = (idx: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const sectionTop = window.scrollY + rect.top;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetProgress = SLIDE_CENTERS[idx];
    window.scrollTo({
      top: sectionTop + targetProgress * scrollable,
      behavior: 'smooth',
    });
  };

  return (
    <section
      id="signature-showcase"
      ref={containerRef}
      aria-label="Signature Menu Showcase"
      className="relative h-[420vh] md:h-[500vh] z-20"
    >
      {/* Soft top edge blend from light landing section into colored showcase */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-20 z-30 bg-gradient-to-b from-[#FAF6EC] to-transparent"
      />

      {/* Sticky 100vh Pinned Stage */}
      <motion.div
        style={{ backgroundColor }}
        className="sticky top-0 h-screen w-full overflow-hidden flex items-center text-white"
      >
        {/* Subtle radial spotlight behind the left dish stage */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            background:
              'radial-gradient(circle at 28% 52%, rgba(255,255,255,0.16) 0%, transparent 52%)',
          }}
        />

        {/* Giant Drifting Background Watermark */}
        <motion.div
          aria-hidden="true"
          style={{ x: watermarkX, willChange: 'transform' }}
          className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <AnimatePresence mode="wait">
            <motion.span
              key={activeItem.watermark}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -18 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="font-serif font-black uppercase tracking-[-0.04em] text-white/10 whitespace-nowrap text-[24vw] md:text-[18vw] leading-none"
            >
              {activeItem.watermark}
            </motion.span>
          </AnimatePresence>
        </motion.div>

        {/* Main 2-Column Content Container */}
        <div className="relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-8 lg:px-12 py-12 flex flex-col md:flex-row items-center justify-center gap-6 md:gap-10">
          {/* LEFT COLUMN (45% on desktop, top on mobile): Dish Stage */}
          <div className="w-full md:w-[45%] flex items-center justify-center relative">
            {/* Exact Handoff Anchor for PizzaTraveler */}
            <div
              data-pizza-slot="showcase-left-entry"
              className="relative w-[240px] h-[240px] sm:w-[300px] sm:h-[300px] md:w-[340px] md:h-[340px] lg:w-[400px] lg:h-[400px] flex items-center justify-center"
            >
              {/* Soft radial ground shadow beneath the dish */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-4 left-1/2 -translate-x-1/2 w-[78%] h-12 rounded-full blur-2xl opacity-60"
                style={{
                  background: 'radial-gradient(circle, rgba(0,0,0,0.85) 0%, transparent 72%)',
                }}
              />

              {/* 5 Preloaded GPU-Animated Dish Layers */}
              {MENU_SHOWCASE_ITEMS.map((item, idx) => (
                <DishLayer
                  key={item.id}
                  item={item}
                  index={idx}
                  progress={smoothProgress}
                />
              ))}

              {/* Floating Parallax Garnishes — 2 visible on mobile, 5 on md+ */}
              <motion.img
                src={primaryFloat}
                alt=""
                aria-hidden="true"
                style={{ y: float1Y, rotate: float1Rot, willChange: 'transform' }}
                className="pointer-events-none select-none absolute -top-5 -left-4 w-12 h-12 sm:w-14 sm:h-14 drop-shadow-lg"
              />
              <motion.img
                src={secondaryFloat}
                alt=""
                aria-hidden="true"
                style={{ y: float2Y, rotate: float2Rot, willChange: 'transform' }}
                className="pointer-events-none select-none absolute -bottom-3 -right-3 w-12 h-12 sm:w-16 sm:h-16 blur-[2px] opacity-90 drop-shadow-lg"
              />
              <motion.img
                src={primaryFloat}
                alt=""
                aria-hidden="true"
                style={{ y: float3Y, rotate: float3Rot, willChange: 'transform' }}
                className="hidden md:block pointer-events-none select-none absolute top-4 -right-6 w-11 h-11 opacity-85 drop-shadow-md"
              />
              <motion.img
                src={secondaryFloat}
                alt=""
                aria-hidden="true"
                style={{ y: float4Y, rotate: float4Rot, willChange: 'transform' }}
                className="hidden md:block pointer-events-none select-none absolute bottom-10 -left-8 w-14 h-14 blur-[2px] opacity-80 drop-shadow-lg"
              />
              <motion.img
                src={primaryFloat}
                alt=""
                aria-hidden="true"
                style={{ y: float5Y, rotate: float5Rot, willChange: 'transform' }}
                className="hidden md:block pointer-events-none select-none absolute -top-8 right-12 w-9 h-9 opacity-75 drop-shadow-md"
              />
            </div>
          </div>

          {/* RIGHT COLUMN (55% on desktop, bottom on mobile): Editorial Details & CTAs */}
          <div className="w-full md:w-[55%] md:pr-10 text-center md:text-left">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeItem.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                transition={{ duration: 0.32, ease: 'easeOut' }}
                className="space-y-4 sm:space-y-5"
              >
                {/* Step Indicator + Category Pill */}
                <div className="flex items-center justify-center md:justify-start gap-3">
                  <span className="font-mono text-[13px] font-bold tracking-[0.2em] text-white/80">
                    {activeItem.step} <span className="text-white/40">/ 05</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[12px] font-semibold uppercase tracking-[0.12em] text-white">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    {activeItem.category}
                  </span>
                </div>

                {/* Dish Title */}
                <h2 className="font-serif text-3xl sm:text-5xl lg:text-[54px] font-bold leading-[1.08] tracking-tight text-white">
                  {activeItem.title}
                </h2>

                {/* Tagline */}
                <p className="text-[15px] sm:text-[17px] text-white/80 leading-relaxed max-w-xl mx-auto md:mx-0">
                  {activeItem.tagline}
                </p>

                {/* Prominent INR Price */}
                <div className="flex items-baseline justify-center md:justify-start gap-3 pt-1">
                  <span className="font-serif text-4xl sm:text-5xl font-bold text-white tabular-nums">
                    {activeItem.priceLabel}
                  </span>
                  <span className="text-[12px] uppercase tracking-[0.14em] text-white/65 font-medium">
                    Fresh to Order · +5% GST
                  </span>
                </div>

                {/* Two Side-by-Side Action Buttons */}
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onOrderItem(activeItem)}
                    className="h-12 px-7 rounded-full bg-white text-[#231815] hover:bg-[#FAF6EC] font-bold text-[15px] inline-flex items-center gap-2 shadow-lg transition-transform active:scale-[0.98] cursor-pointer"
                  >
                    <span>Order Now</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onViewMenu}
                    className="h-12 px-7 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/30 text-white font-semibold text-[15px] inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <UtensilsCrossed className="w-4 h-4" />
                    <span>View Menu</span>
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Right Edge Vertical Progress Rail (5 Clickable Dots) */}
        <nav
          aria-label="Signature dishes navigation"
          className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-3"
        >
          {MENU_SHOWCASE_ITEMS.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSlide(idx)}
                aria-label={`Jump to ${item.title}`}
                aria-current={isActive ? 'step' : undefined}
                title={`${item.step}. ${item.title} (${item.priceLabel})`}
                className="group relative flex items-center justify-center p-1.5 cursor-pointer"
              >
                <span
                  className={`block rounded-full transition-all duration-300 ${
                    isActive
                      ? 'w-2.5 h-8 bg-white shadow-[0_0_12px_rgba(255,255,255,0.65)]'
                      : 'w-2 h-2 bg-white/40 group-hover:bg-white/80'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Bottom Scroll Hint */}
        <div className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 text-[11px] uppercase tracking-[0.22em] text-white/55 font-semibold">
          Scroll to explore · {activeItem.step} / 05
        </div>
      </motion.div>

      {/* Soft bottom edge blend back into the light landing page */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 right-0 h-20 z-30 bg-gradient-to-t from-[#FAF6EC] to-transparent"
      />
    </section>
  );
}
