import type { MetadataRoute } from 'next';

// Makes the app installable on a phone: its own icon, name and window without browser bars
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Credit Ledger',
    short_name: 'Credit Ledger',
    description: 'Credit sales, payments received and overdue balances.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    // The green of components/SplashScreen.tsx; once a page is open, its own white themeColor takes over
    background_color: '#065f46',
    theme_color: '#065f46',
    categories: ['business', 'finance'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    // Press and hold the app icon
    shortcuts: [
      { name: 'New sale', url: '/sales/new', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Record payment', url: '/payments/new', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Overdue', url: '/overdue', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
