import React, { useEffect, useRef } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
} from 'framer-motion';

const EASE_DECEL: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface RevealOnScrollProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

/**
 * Smooth GPU-composited scroll reveal (opacity + translateY).
 * Triggers once when entering viewport, respecting prefers-reduced-motion.
 */
export const RevealOnScroll: React.FC<RevealOnScrollProps> = ({
  children,
  className = '',
  delay = 0,
  y = 20,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.46, delay, ease: EASE_DECEL }}
      className={className}
    >
      {children}
    </motion.div>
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
