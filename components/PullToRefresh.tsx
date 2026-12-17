'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDown, Loader2 } from 'lucide-react';

const TRIGGER = 72; // pulled this far (after resistance), letting go refreshes
const MAX = 96;

/** True when something between the touched element and the page is scrolled down or is a dialog */
function insideOtherScroll(target: EventTarget | null) {
  for (let el = target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
    if (el.tagName === 'DIALOG' || el.scrollTop > 0) return true;
  }
  return false;
}

/**
 * Pull down at the top of a page to load the latest figures (touch screens). Refreshes the
 * data only: anything typed in a form stays.
 */
export function PullToRefresh() {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const [pull, setPull] = useState(0);
  const gesture = useRef<{ x: number; y: number; pull: number; active: boolean } | null>(null);

  useEffect(() => {
    const start = (e: TouchEvent) => {
      const ok = e.touches.length === 1 && window.scrollY <= 0 && !insideOtherScroll(e.target);
      gesture.current = ok ? { x: e.touches[0].clientX, y: e.touches[0].clientY, pull: 0, active: false } : null;
    };
    const move = (e: TouchEvent) => {
      const g = gesture.current;
      if (!g) return;
      const dx = e.touches[0].clientX - g.x;
      const dy = e.touches[0].clientY - g.y;
      if (!g.active) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        // Sideways or upwards: a normal scroll or swipe
        if (dy <= 0 || Math.abs(dx) > dy || e.touches.length > 1) {
          gesture.current = null;
          return;
        }
        g.active = true;
      }
      g.pull = window.scrollY > 0 ? 0 : Math.min(MAX, Math.max(0, dy * 0.45));
      setPull(g.pull);
    };
    const end = () => {
      const g = gesture.current;
      gesture.current = null;
      if (!g?.active) return;
      setPull(0);
      if (g.pull >= TRIGGER && navigator.onLine) startRefresh(() => router.refresh());
    };
    const cancel = () => {
      gesture.current = null;
      setPull(0);
    };

    window.addEventListener('touchstart', start, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', end);
    window.addEventListener('touchcancel', cancel);
    return () => {
      window.removeEventListener('touchstart', start);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', end);
      window.removeEventListener('touchcancel', cancel);
    };
  }, [router]);

  const shown = isRefreshing ? 56 : pull;
  return (
    <div
      role="status"
      className="print:hidden lg:hidden pointer-events-none fixed z-40 top-[env(safe-area-inset-top)] left-1/2 -ml-5 w-10 h-10 rounded-full bg-white border border-zinc-200 shadow-md text-emerald-700 flex items-center justify-center"
      style={{
        transform: `translateY(${shown - 44}px)`,
        opacity: shown ? Math.min(1, shown / 48) : 0,
        transition: pull ? 'none' : 'transform 200ms ease-out, opacity 200ms ease-out',
      }}
    >
      {isRefreshing ? (
        <>
          <Loader2 className="w-5 h-5 animate-spin" />
          <span className="sr-only">Refreshing</span>
        </>
      ) : (
        <ArrowDown className={`w-5 h-5 transition-transform ${pull >= TRIGGER ? 'rotate-180' : ''}`} aria-hidden="true" />
      )}
    </div>
  );
}
