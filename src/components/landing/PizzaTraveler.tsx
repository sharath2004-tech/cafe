import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react';

/**
 * Scroll-choreographed Traveling Pizza layer.
 * - Fixed, non-blocking overlay (`pointer-events-none`) on md+ screens.
 * - Disabled on mobile (`hidden md:flex`) so it never overlaps text on small viewports.
 * - Spring-smoothed 5-stage choreography across the full landing page scroll.
 */
export function PizzaTraveler() {
  const reduced = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smooth = useSpring(scrollYProgress, {
    stiffness: 70,
    damping: 20,
    mass: 0.5,
  });

  // 5-stage scroll choreography keyframes:
  // 0.00-0.18 Hero | 0.18-0.38 Story | 0.38-0.58 Ingredients | 0.58-0.82 Menu | 0.82-1.00 CTA
  const stops = [0, 0.18, 0.38, 0.58, 0.82, 1];
  const x = useTransform(smooth, stops, ['28vw', '28vw', '-26vw', '0vw', '32vw', '22vw']);
  const y = useTransform(smooth, stops, ['0vh', '2vh', '0vh', '2vh', '-4vh', '4vh']);
  const scale = useTransform(smooth, stops, [1.15, 1.12, 0.9, 1.05, 0.75, 1.0]);
  const rotate = useTransform(smooth, stops, [0, 12, 110, 220, 310, 360]);

  // Subtle 3D tilt during horizontal travel transitions
  const rotateX = useTransform(smooth, [0, 0.18, 0.28, 0.38, 0.48, 0.58, 0.7, 0.82, 0.92, 1], [0, 4, 14, 0, -10, 0, 12, 0, -8, 0]);
  const rotateY = useTransform(smooth, [0, 0.18, 0.28, 0.38, 0.48, 0.58, 0.7, 0.82, 0.92, 1], [0, -6, -16, 4, 14, 0, 16, -4, -10, 0]);

  // Floating basil leaves parallax around the hero/craft stages
  const leaf1Y = useTransform(smooth, [0, 1], [-24, 90]);
  const leaf2Y = useTransform(smooth, [0, 1], [30, -80]);
  const leafOpacity = useTransform(smooth, [0, 0.2, 0.55, 0.75, 1], [0.95, 0.8, 0.9, 0.35, 0.85]);

  if (reduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 hidden md:flex items-center justify-center overflow-hidden"
      style={{ perspective: 1200 }}
    >
      <motion.div
        style={{ x, y, scale, rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative w-[340px] h-[340px] lg:w-[400px] lg:h-[400px] flex items-center justify-center"
      >
        {/* Soft warm drop shadow underneath */}
        <div
          className="absolute inset-6 rounded-full blur-2xl opacity-35"
          style={{ background: 'radial-gradient(circle, #2B1B12 0%, transparent 72%)', transform: 'translateY(18px)' }}
        />

        {/* Rotating Transparent Pizza PNG */}
        <motion.div style={{ rotate }} className="relative w-full h-full flex items-center justify-center">
          <img
            src="/pizza.png"
            alt=""
            className="w-[92%] h-[92%] object-contain drop-shadow-[0_28px_34px_rgba(43,27,18,0.34)]"
          />
        </motion.div>

        {/* Floating Basil Leaf Accents */}
        <motion.span
          style={{ y: leaf1Y, opacity: leafOpacity }}
          className="absolute -top-3 -left-2 text-3xl drop-shadow-md select-none"
        >
          🌿
        </motion.span>
        <motion.span
          style={{ y: leaf2Y, opacity: leafOpacity }}
          className="absolute -bottom-2 -right-1 text-2xl drop-shadow-md select-none rotate-45"
        >
          🌿
        </motion.span>
      </motion.div>
    </div>
  );
}
