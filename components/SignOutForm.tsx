'use client';

import React from 'react';
import { signOutAction } from '@/app/actions/auth';
import { turnOffPush } from '@/lib/push-client';

/** Signs out, and stops this phone's notifications so the next person doesn't see them */
export function SignOutForm({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <form
      className={className}
      action={async () => {
        await turnOffPush().catch(() => {});
        await signOutAction();
      }}
    >
      {children}
    </form>
  );
}
