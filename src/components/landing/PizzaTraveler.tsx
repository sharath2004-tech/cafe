import { RefObject, useEffect, useState } from 'react';
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';

interface PizzaTravelerProps {
  /** Reference to the MenuScrollShowcase tall wrapper for exact scroll-stop alignment */
  showcaseContainerRef?: RefObject<HTMLDivElement | null>;
  /** True while MenuScrollShowcase is actively pinned (0.01 < progress < 0.99) */
  hiddenDuringShowcase?: boolean;
}

interface DockMetrics {
  startRatio: number;
  endRatio: number;
  dockX: number;
  dockY: number;
  dockScale: number;
}

const DEFAULT_METRICS: DockMetrics = {
  startRatio: 0.24,
  endRatio: 0.68,
  dockX: -280,
  dockY: 0,
  dockScale: 0.98,
};

/**
 * Scroll-choreographed Traveling Pizza layer (desktop + mobile/Capacitor app)
 * with seamless handoff into MenuScrollShowcase (`data-pizza-slot="showcase-left-entry"`).
 * - Fixed, non-blocking overlay (`pointer-events-none`) on all viewports.
 * - Automatically hides (`opacity: 0`) while MenuScrollShowcase is pinned so Slide 1
 *   takes over with zero double-pizza overlap, then restores smoothly above/below it.
 */
export function PizzaTraveler({
  showcaseContainerRef,
  hiddenDuringShowcase = false,
}: PizzaTravelerProps) {
  const reduced = useReducedMotion();
  const [metrics, setMetrics] = useState<DockMetrics>(DEFAULT_METRICS);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const measure = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      setViewport({ w: vw, h: vh });

      const container = showcaseContainerRef?.current;
      if (!container) return;

      const totalScrollable = Math.max(1, document.documentElement.scrollHeight - vh);
      const containerTop = container.getBoundingClientRect().top + window.scrollY;
      const containerScrollable = Math.max(1, container.offsetHeight - vh);

      const startRatio = Math.min(0.45, Math.max(0.08, containerTop / totalScrollable));
      const endRatio = Math.min(
        0.92,
        Math.max(startRatio + 0.15, (containerTop + containerScrollable) / totalScrollable)
      );

      // Measure the exact dish slot inside MenuScrollShowcase relative to its sticky stage
      const slot = container.querySelector<HTMLElement>('[data-pizza-slot="showcase-left-entry"]');
      const stage = container.querySelector<HTMLElement>('.sticky');
      const isMobile = vw < 768;
      let dockX = isMobile ? 0 : -vw * 0.23;
      let dockY = isMobile ? -vh * 0.2 : 0;
      let dockScale = 0.98;

      if (slot && stage) {
        const slotRect = slot.getBoundingClientRect();
        const stageRect = stage.getBoundingClientRect();
        dockX = slotRect.left + slotRect.width / 2 - vw / 2;
        dockY = slotRect.top + slotRect.height / 2 - (stageRect.top + stageRect.height / 2);
        const baseSize = vw >= 1024 ? 400 : vw >= 768 ? 340 : 220;
        dockScale = Math.max(0.7, Math.min(1.25, slotRect.width / baseSize));
      }

      setMetrics({ startRatio, endRatio, dockX, dockY, dockScale });
    };

    measure();
    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, [showcaseContainerRef]);

  const { scrollYProgress } = useScroll();
  const smooth = useSpring(scrollYProgress, {
    stiffness: 75,
    damping: 22,
    mass: 0.45,
  });

  const { startRatio, endRatio, dockX, dockY, dockScale } = metrics;
  const beforeMid = startRatio * 0.55;
  const afterSpan = Math.max(0.08, 1 - endRatio);
  const craftStop = Math.min(0.96, endRatio + afterSpan * 0.32);
  const menuStop = Math.min(0.98, endRatio + afterSpan * 0.72);

  const vw = viewport.w;
  const vh = viewport.h;
  const isMobile = vw < 768;

  const stops = [0, beforeMid, startRatio, endRatio, craftStop, menuStop, 1];

  // Responsive GPU-composited X/Y/Scale/Rotate keyframes
  const x = useTransform(
    smooth,
    stops,
    isMobile
      ? [
          0, // Hero: centered in hero pizza space
          vw * 0.32, // Story: glides to right edge so text stays readable
          dockX, // Exact top-center dock entering MenuScrollShowcase
          dockX, // Resumes cleanly exiting MenuScrollShowcase
          -vw * 0.32, // Craft: glides to left edge
          vw * 0.32, // Menu: glides to right corner
          vw * 0.24, // CTA: glides beside Order Now
        ]
      : [
          vw * 0.28, // Hero (right)
          -vw * 0.26, // Story (left)
          dockX, // Exact left-side dock entering MenuScrollShowcase
          dockX, // Resumes cleanly exiting MenuScrollShowcase
          0, // Ingredients / Craft (center)
          vw * 0.32, // Menu / Deals (right edge)
          vw * 0.22, // Order CTA (beside CTA button)
        ]
  );

  const y = useTransform(
    smooth,
    stops,
    isMobile
      ? [
          vh * 0.06, // Hero
          -vh * 0.26, // Story (tucked top-right)
          dockY, // Exact dock entering MenuScrollShowcase
          dockY, // Resumes exiting MenuScrollShowcase
          -vh * 0.24, // Craft (tucked top-left)
          vh * 0.26, // Menu (tucked bottom-right)
          -vh * 0.22, // CTA (top-right)
        ]
      : [0, 8, dockY, dockY, 10, -24, 24]
  );

  const scale = useTransform(
    smooth,
    stops,
    isMobile
      ? [
          1.0, // Hero
          0.66, // Story
          dockScale, // Exact match to Slide 1 inside MenuScrollShowcase
          dockScale, // Resume exiting showcase
          0.64, // Craft
          0.58, // Menu
          0.72, // CTA
        ]
      : [
          1.15, // Hero
          0.92, // Story
          dockScale, // Exact match to Slide 1 inside MenuScrollShowcase
          dockScale, // Resume exiting showcase
          1.05, // Ingredients / Craft
          0.75, // Menu / Deals
          1.0, // Order CTA
        ]
  );

  // Arrive at 360deg (= 0deg visually) when docking into Slide 1 so there is zero rotation jump
  const rotate = useTransform(smooth, stops, [0, 140, 360, 360, 480, 620, 720]);

  // Subtle 3D tilt during horizontal travel transitions (disabled if reduced motion)
  const rotateX = useTransform(
    smooth,
    [0, beforeMid * 0.5, beforeMid, startRatio, endRatio, craftStop, menuStop, 1],
    reduced ? [0, 0, 0, 0, 0, 0, 0, 0] : [0, 12, 4, 0, 0, -10, 10, 0]
  );
  const rotateY = useTransform(
    smooth,
    [0, beforeMid * 0.5, beforeMid, startRatio, endRatio, craftStop, menuStop, 1],
    reduced ? [0, 0, 0, 0, 0, 0, 0, 0] : [0, -14, -4, 0, 0, 12, 14, -6]
  );

  // Floating basil leaves parallax
  const leaf1Y = useTransform(smooth, [0, 1], [-18, 72]);
  const leaf2Y = useTransform(smooth, [0, 1], [24, -64]);
  const leafOpacity = useTransform(
    smooth,
    [0, beforeMid, startRatio, endRatio, 1],
    [0.95, 0.75, 0.15, 0.15, 0.85]
  );

  return (
    <motion.div
      aria-hidden="true"
      animate={{ opacity: hiddenDuringShowcase ? 0 : 1 }}
      transition={{ duration: 0.14, ease: 'easeOut' }}
      className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center overflow-hidden"
      style={{ perspective: 1200 }}
    >
      <motion.div
        style={{ x, y, scale, rotateX, rotateY, transformStyle: 'preserve-3d', willChange: 'transform' }}
        className="relative w-[220px] h-[220px] md:w-[340px] md:h-[340px] lg:w-[400px] lg:h-[400px] flex items-center justify-center"
      >
        {/* Soft warm drop shadow underneath */}
        <div
          className="absolute inset-6 rounded-full blur-2xl opacity-35"
          style={{
            background: 'radial-gradient(circle, #2B1B12 0%, transparent 72%)',
            transform: 'translateY(16px)',
          }}
        />

        {/* Rotating Transparent Pizza PNG (matches Slide 1 of MenuScrollShowcase) */}
        <motion.div style={{ rotate }} className="relative w-full h-full flex items-center justify-center">
          <img
            src="/images/full-pizza.webp"
            alt=""
            loading="eager"
            decoding="async"
            className="w-[90%] h-[90%] object-contain drop-shadow-[0_24px_30px_rgba(43,27,18,0.34)]"
          />
        </motion.div>

        {/* Floating Basil Leaf Accents */}
        <motion.img
          src="/images/float-basil.svg"
          alt=""
          style={{ y: leaf1Y, opacity: leafOpacity }}
          className="absolute -top-2 -left-2 w-9 h-9 md:w-12 md:h-12 drop-shadow-md select-none"
        />
        <motion.img
          src="/images/float-basil.svg"
          alt=""
          style={{ y: leaf2Y, opacity: leafOpacity }}
          className="absolute -bottom-2 -right-1 w-8 h-8 md:w-10 md:h-10 drop-shadow-md select-none rotate-45"
        />
      </motion.div>
    </motion.div>
  );
}
