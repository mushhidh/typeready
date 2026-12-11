'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function ExamTimer({ remainingMs }: { remainingMs: number }) {
  const router = useRouter();
  const [seconds, setSeconds] = useState(Math.ceil(remainingMs / 1000));
  useEffect(() => {
    const deadline = performance.now() + remainingMs;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setSeconds(remaining);
      if (remaining === 0) {
        window.clearInterval(interval);
        router.refresh();
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [remainingMs, router]);
  const minutes = Math.floor(seconds / 60);
  return <strong aria-label="Time remaining" role="timer">{minutes}:{String(seconds % 60).padStart(2, '0')} remaining</strong>;
}
