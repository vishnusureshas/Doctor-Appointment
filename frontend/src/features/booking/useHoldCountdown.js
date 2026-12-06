import { useEffect, useState } from 'react';

export default function useHoldCountdown(holdExpiresAt) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!holdExpiresAt) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [holdExpiresAt]);

  if (!holdExpiresAt) return { remainingMs: 0, expired: false, label: null };

  const remainingMs = Math.max(0, new Date(holdExpiresAt).getTime() - now);
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');

  return {
    remainingMs,
    expired: remainingMs <= 0,
    label: `${minutes}:${seconds}`,
  };
}
