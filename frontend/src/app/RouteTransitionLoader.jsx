import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import LoadingScreen from '../components/LoadingScreen';

// Routes that own their own transition UI (the login screen renders the
// "signing you out" state before redirecting here).
const IGNORED_PATHS = new Set(['/login']);

const FADE_AFTER = 520;
const CLEAR_AFTER = 820;

function moduleLabel(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  const last = segments[segments.length - 1];
  if (!last) return 'home';
  return last.replaceAll('-', ' ');
}

// Shows a short branded splash while the app switches modules (route changes).
// The first render is skipped so a normal page load is not covered, and the
// splash fades out instead of vanishing abruptly.
export default function RouteTransitionLoader() {
  const { pathname } = useLocation();
  const [phase, setPhase] = useState('idle');
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return undefined;
    }

    if (IGNORED_PATHS.has(pathname)) {
      setPhase('idle');
      return undefined;
    }

    setPhase('visible');
    const fadeTimer = setTimeout(() => setPhase('leaving'), FADE_AFTER);
    const clearTimer = setTimeout(() => setPhase('idle'), CLEAR_AFTER);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(clearTimer);
    };
  }, [pathname]);

  if (phase === 'idle') return null;

  const label = moduleLabel(pathname);

  return (
    <div
      className={`transition-opacity duration-300 ${
        phase === 'leaving' ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <LoadingScreen
        title={`Loading ${label}`}
        subtitle="Just a moment while we prepare the next screen."
      />
    </div>
  );
}
