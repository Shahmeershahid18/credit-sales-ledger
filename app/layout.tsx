import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { SplashScreen } from '@/components/SplashScreen';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

// iPhones show the splash screen whose size matches exactly: points wide, points high, pixels per point
const SPLASH_SCREENS = [
  [375, 667, 2],
  [414, 896, 2],
  [375, 812, 3],
  [414, 896, 3],
  [414, 736, 3],
  [390, 844, 3],
  [428, 926, 3],
  [393, 852, 3],
  [430, 932, 3],
  [402, 874, 3],
  [420, 912, 3],
  [440, 956, 3],
].map(([w, h, ratio]) => ({
  url: `/splash/${w * ratio}x${h * ratio}.png`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`,
}));

// Chrome offers to install the app once, often before the page's code has loaded. Keep the
// offer for the Install button (components/InstallApp.tsx).
const KEEP_INSTALL_PROMPT = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__installPrompt=e;dispatchEvent(new Event('installpromptchange'))});addEventListener('appinstalled',function(){window.__installPrompt=null});`;

export const metadata: Metadata = {
  title: {
    default: 'Credit Ledger',
    template: '%s · Credit Ledger',
  },
  description: 'Track credit sales, payments received and overdue balances customer-wise.',
  applicationName: 'Credit Ledger',
  // Opened from an iPhone's home screen: no browser bars, and a splash screen while it loads
  appleWebApp: { capable: true, title: 'Credit Ledger', statusBarStyle: 'default', startupImage: SPLASH_SCREENS },
  other: { 'apple-mobile-web-app-capable': 'yes' },
  // iPhones turn amounts and dates into phone links otherwise
  formatDetection: { telephone: false, date: false, address: false, email: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover', // use the whole screen; bars keep clear of the notch with safe-area insets
  themeColor: '#ffffff',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // SplashScreen marks <html> before React starts
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full flex flex-col bg-zinc-50 text-zinc-900 font-sans">
        <script dangerouslySetInnerHTML={{ __html: KEEP_INSTALL_PROMPT }} />
        <SplashScreen />
        {children}
      </body>
    </html>
  );
}
