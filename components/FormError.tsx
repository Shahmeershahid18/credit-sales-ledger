'use client';

import React, { useEffect, useRef } from 'react';

/**
 * What is wrong with a form, at its top. Scrolls into view when it appears and on every
 * further try: on phones the save button is always on screen but the message may not be.
 */
export function FormError({ message }: { message: string | null }) {
  const ref = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!message || !el) return;
    const show = () => el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    show();
    const form = el.closest('form');
    form?.addEventListener('submit', show);
    return () => form?.removeEventListener('submit', show);
  }, [message]);

  if (!message) return null;
  return (
    <p ref={ref} role="alert" className="scroll-mt-24 scroll-mb-24 px-3 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
      {message}
    </p>
  );
}
