'use client';

import { useEffect, useState } from 'react';

const formatter = new Intl.NumberFormat('en');

export default function AnimatedCount({ value }: { value: number }) {
  const [count, setCount] = useState(value);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !value) return;
    const start = performance.now();
    let frame: number;
    function tick(now: number) {
      const progress = Math.min(1, (now - start) / 320);
      setCount(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <strong aria-label={formatter.format(value)}>{formatter.format(count)}</strong>;
}
