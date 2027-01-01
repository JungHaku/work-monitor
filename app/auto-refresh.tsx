'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const EVERY = 60_000;

/** Keeps an open page current: every minute while it's visible, and when you come back to it. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    const timer = setInterval(refresh, EVERY);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router]);
  return null;
}
