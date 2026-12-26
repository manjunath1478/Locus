import { forwardRef } from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'motion/react';
import { cn } from '@/lib/utils';

export type LiquidGlassSurfaceProps = HTMLMotionProps<'div'> & {
  activeGlow?: boolean;
};

export const LiquidGlassSurface = forwardRef<HTMLDivElement, LiquidGlassSurfaceProps>(
  function LiquidGlassSurface({ activeGlow, className = '', ...props }, ref) {
    const reduced = useReducedMotion();
    return (
      <motion.div
        ref={ref}
        initial={reduced ? false : { opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className={cn('liquid-glass', className)}
        data-glow={activeGlow}
        {...props}
      />
    );
  },
);
