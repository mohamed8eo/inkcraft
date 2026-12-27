import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
} from 'framer-motion';

interface RevealOnScrollProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

/**
 * Progressive-enhancement scroll reveal (opacity + translateY).
 * Content is ALWAYS visible (opacity: 1) in prerendered HTML and if JS fails.
 * Only elements below the viewport when JS hydrates animate gently into view.
 * Honors prefers-reduced-motion.
 */
export const RevealOnScroll: React.FC<RevealOnScrollProps> = ({
  children,
  className = '',
  delay = 0,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<'static' | 'hidden' | 'shown'>('static');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const rect = el.getBoundingClientRect();
    // Already visible or above the fold: leave visible with no flash
    if (rect.top < window.innerHeight * 0.94) {
      return;
    }

    setPhase('hidden');
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setPhase('shown');
          observer.disconnect();
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -24px 0px' }
    );
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  const stateClass =
    phase === 'hidden'
      ? 'reveal-pending'
      : phase === 'shown'
        ? 'reveal-visible'
        : '';

  return (
    <div
      ref={ref}
      className={`reveal-block ${stateClass} ${className}`}
      style={delay > 0 ? { transitionDelay: `${delay}s` } : undefined}
    >
      {children}
    </div>
  );
};

interface InteractiveCardProps {
  children: React.ReactNode;
  className?: string;
  tiltAmount?: number;
  glare?: boolean;
}

/**
 * Mouse-interactive stationery card using Framer Motion springs (zero React re-renders).
 * Gives a tactile subtle 3D lift + warm paper sheen tracking the cursor.
 */
export const InteractiveCard: React.FC<InteractiveCardProps> = ({
  children,
  className = '',
  tiltAmount = 5,
  glare = true,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);

  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);
  const glareOpacity = useMotionValue(0);

  const springX = useSpring(rotateX, { stiffness: 320, damping: 24, mass: 0.6 });
  const springY = useSpring(rotateY, { stiffness: 320, damping: 24, mass: 0.6 });
  const springGlareOpacity = useSpring(glareOpacity, { stiffness: 260, damping: 26 });

  const glareBg = useMotionTemplate`radial-gradient(280px circle at ${glareX}% ${glareY}%, rgba(255, 250, 224, 0.48), transparent 68%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    rotateY.set((px - 0.5) * tiltAmount * 2);
    rotateX.set((0.5 - py) * tiltAmount * 2);
    glareX.set(px * 100);
    glareY.set(py * 100);
    glareOpacity.set(1);
  };

  const handlePointerLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
    glareOpacity.set(0);
  };

  return (
    <div style={{ perspective: 900 }} className="h-full">
      <motion.div
        ref={ref}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        whileHover={{ y: -3, scale: 1.01 }}
        whileTap={{ scale: 0.992 }}
        transition={{ type: 'spring', stiffness: 380, damping: 26 }}
        style={{
          rotateX: springX,
          rotateY: springY,
          transformStyle: 'preserve-3d',
        }}
        className={`relative h-full will-change-transform ${className}`}
      >
        {children}
        {glare && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] z-10"
            style={{
              background: glareBg,
              opacity: springGlareOpacity,
            }}
          />
        )}
      </motion.div>
    </div>
  );
};

/**
 * Subtle warm desk-lamp glow that follows mouse movement with spring physics.
 * Pure GPU-composited motion values (zero React re-renders).
 */
export const CursorDeskGlow: React.FC = () => {
  const x = useMotionValue(-300);
  const y = useMotionValue(-300);
  const opacity = useMotionValue(0);

  const springX = useSpring(x, { stiffness: 220, damping: 28, mass: 0.5 });
  const springY = useSpring(y, { stiffness: 220, damping: 28, mass: 0.5 });
  const springOpacity = useSpring(opacity, { stiffness: 180, damping: 24 });

  const background = useMotionTemplate`radial-gradient(380px circle at ${springX}px ${springY}px, rgba(236, 214, 109, 0.22), rgba(35, 71, 168, 0.05) 45%, transparent 72%)`;

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      x.set(e.clientX);
      y.set(e.clientY);
      opacity.set(1);
    };
    const onLeave = () => opacity.set(0);

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
    };
  }, [x, y, opacity]);

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 hidden md:block"
      style={{ background, opacity: springOpacity }}
    />
  );
};
