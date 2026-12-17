'use client';

import React, { ViewTransition } from 'react';
import { usePathname } from 'next/navigation';

const DIRECTIONS = { 'nav-forward': 'nav-forward', 'nav-back': 'nav-back', default: 'none' };

/**
 * Slides pages in on phones: links tagged transitionTypes={['nav-forward']} open from the
 * right, the back arrow ('nav-back') from the left. Everything else swaps at once.
 * Keyed by path so each page enters and leaves. Motion is in globals.css.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition key={usePathname()} enter={DIRECTIONS} exit={DIRECTIONS} default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
