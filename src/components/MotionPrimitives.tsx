import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import { useRef } from 'react';

export const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface MagneticButtonProps {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  ariaLabel?: string;
  strength?: number;
}

export function MagneticButton({
  children,
  className = '',
  onClick,
  type = 'button',
  disabled = false,
  ariaLabel,
  strength = 6,
}: MagneticButtonProps) {
  const prefersReduced = useReducedMotion();
  const ref = useRef<HTMLButtonElement | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 260, damping: 20, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 260, damping: 20, mass: 0.4 });

  const handleMove = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (prefersReduced || disabled) return;
    if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) return;
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const relY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    x.set(relX * strength);
    y.set(relY * (strength * 0.75));
  };

  const handleLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <motion.button
      ref={ref}
      type={type}
      disabled={disabled}
      aria-label={ariaLabel}
      onClick={onClick}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={prefersReduced ? undefined : { x: springX, y: springY }}
      whileTap={prefersReduced ? undefined : { scale: 0.98 }}
      className={className}
    >
      {children}
    </motion.button>
  );
}

interface SpotlightCardProps {
  children: ReactNode;
  className?: string;
  dark?: boolean;
  delay?: number;
}

export function SpotlightCard({
  children,
  className = '',
  dark = false,
  delay = 0,
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handleMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.28, delay, ease: EASE_OUT_EXPO }}
      className={`spotlight-card ${dark ? 'spotlight-card-dark' : ''} ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function SceneLoadingFallback({
  title,
  subtitle,
  minHeightClass = 'min-h-[380px]',
}: {
  title: string;
  subtitle: string;
  minHeightClass?: string;
}) {
  return (
    <div
      className={`relative flex w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-[#080d1a] p-8 text-center text-white ${minHeightClass}`}
    >
      <div className="relative flex h-16 w-16 items-center justify-center">
        <div className="absolute inset-0 rounded-full border border-indigo-500/35 animate-ping" />
        <div className="h-9 w-9 rotate-45 rounded-lg border border-indigo-400/70 bg-indigo-500/15" />
      </div>
      <p className="mt-4 font-display text-sm font-semibold text-white">{title}</p>
      <p className="mt-1 text-xs text-slate-400">{subtitle}</p>
    </div>
  );
}
