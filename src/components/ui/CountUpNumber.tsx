import React, { useEffect, useRef, useState } from 'react';

interface CountUpNumberProps {
  value: number;
  durationMs?: number;
  formatter?: (val: number) => string;
  className?: string;
}

/**
 * Smooth odometer-style number count-up that uses tabular numerals and
 * skips animation entirely when `prefers-reduced-motion: reduce` is active.
 */
export const CountUpNumber: React.FC<CountUpNumberProps> = ({
  value,
  durationMs = 450,
  formatter = (v) => Math.round(v).toLocaleString('en-IN'),
  className = '',
}) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState<number>(safeTarget);
  const prevTargetRef = useRef<number>(safeTarget);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const startVal = prevTargetRef.current;
    prevTargetRef.current = safeTarget;

    if (startVal === safeTarget) {
      setDisplayValue(safeTarget);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || durationMs <= 0) {
      setDisplayValue(safeTarget);
      return;
    }

    const startTime = performance.now();
    const delta = safeTarget - startVal;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out curve for crisp mechanical odometer settling
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(startVal + delta * eased);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setDisplayValue(safeTarget);
        rafRef.current = null;
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [safeTarget, durationMs]);

  return (
    <span className={`tabular-nums slashed-zero ${className}`}>
      {formatter(displayValue)}
    </span>
  );
};
