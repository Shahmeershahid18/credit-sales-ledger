import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Run on everything except static assets, image optimization, app icons, what the phone
  // loads to install the app, and api/ (the daily reminders check their own secret)
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest$|sw.js$|offline.html$|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
