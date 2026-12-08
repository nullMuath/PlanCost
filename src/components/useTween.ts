import { useEffect, useRef, useState } from 'react';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Smoothly animate an array of numbers toward new targets with
 * requestAnimationFrame. Jumps straight to the target when the user
 * prefers reduced motion or when the array length changes.
 */
export function useTween(target: number[], duration = 450): number[] {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  const current = useRef(target);
  const key = target.join('|');

  useEffect(() => {
    if (prefersReducedMotion() || current.current.length !== target.length) {
      current.current = target;
      setValue(target);
      return;
    }
    from.current = current.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const k = ease(t);
      const next = target.map((v, i) => {
        const a = from.current[i];
        return Number.isFinite(a) && Number.isFinite(v) ? a + (v - a) * k : v;
      });
      current.current = next;
      setValue(next);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, duration]);

  return value;
}

/** Single-number convenience wrapper. */
export function useTweenNumber(target: number, duration = 450): number {
  return useTween([target], duration)[0];
}
