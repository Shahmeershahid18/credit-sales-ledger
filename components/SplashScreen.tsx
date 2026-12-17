import React from 'react';

// Shown once each time the installed app is opened on a phone, and never in a browser tab. The
// iPhone images in public/splash are pictures of this same artwork, so one runs into the other;
// Android only shows a colour and the icon (app/manifest.ts) before this. See app/globals.css.
const SHOW_ONCE = `try{var s=matchMedia('(display-mode: standalone)').matches||navigator.standalone;if(s&&!sessionStorage.getItem('splash')){sessionStorage.setItem('splash','1');var d=document.documentElement;d.dataset.splash='standalone' in navigator?'ios':'on';d.style.setProperty('--screen-h',screen.height+'px');setTimeout(function(){delete d.dataset.splash},2500)}}catch(e){}`;

// Widths of the name, the note under it and the amount; whether the entry is settled
const ENTRIES: [number, number, number, boolean][] = [
  [104, 62, 58, true],
  [84, 74, 46, true],
  [116, 54, 64, false],
  [92, 66, 50, true],
  [108, 58, 60, false],
];

export function SplashScreen() {
  return (
    <>
      <div className="splash" aria-hidden="true">
        <SplashArt />
      </div>
      <script dangerouslySetInnerHTML={{ __html: SHOW_ONCE }} />
    </>
  );
}

function SplashArt() {
  return (
    <svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" className="w-full h-full block">
      <defs>
        <linearGradient id="splash-bg" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor="#047857" />
          <stop offset="0.55" stopColor="#065f46" />
          <stop offset="1" stopColor="#022c22" />
        </linearGradient>
        <radialGradient id="splash-glow">
          <stop offset="0" stopColor="#34d399" stopOpacity="0.5" />
          <stop offset="1" stopColor="#34d399" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="splash-tile" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d1fae5" />
        </linearGradient>
        <linearGradient id="splash-ink" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#10b981" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="splash-shade" gradientUnits="userSpaceOnUse" x1="0" y1="700" x2="0" y2="870">
          <stop offset="0" stopColor="#047857" stopOpacity="0" />
          <stop offset="1" stopColor="#047857" stopOpacity="0.8" />
        </linearGradient>
        <filter id="splash-shadow" x="-40%" y="-40%" width="180%" height="190%">
          <feDropShadow dx="0" dy="14" stdDeviation="16" floodColor="#022c22" floodOpacity="0.45" />
        </filter>
      </defs>

      {/* Wide enough to cover any screen the drawing is centred on */}
      <rect x="-400" y="-400" width="1190" height="1644" fill="url(#splash-bg)" />
      <circle cx="195" cy="262" r="300" fill="url(#splash-glow)" />

      <g className="splash-logo">
        <g transform="translate(143 196)">
          <rect width="104" height="104" rx="27" fill="url(#splash-tile)" filter="url(#splash-shadow)" />
          <g transform="scale(3.25)">
            <path d="M9 10.5h14M9 16h10M9 21.5h6" fill="none" stroke="url(#splash-ink)" strokeWidth="2.75" strokeLinecap="round" />
            <circle cx="22" cy="21.5" r="2.25" fill="#34d399" />
          </g>
        </g>
        <text x="195" y="352" textAnchor="middle" fill="#fff" fontSize="33" fontWeight="600" letterSpacing="-0.8">
          Credit Ledger
        </text>
        <text x="195" y="381" textAnchor="middle" fill="#a7f3d0" fontSize="15.5">
          Sales, payments and balances
        </text>
      </g>

      <g className="splash-sheet">
        <g transform="rotate(-9 195 700)">
          <rect x="34" y="500" width="322" height="520" rx="26" fill="#34d399" fillOpacity="0.32" />
        </g>
        <g transform="rotate(5 195 700)">
          <rect x="34" y="500" width="322" height="520" rx="26" fill="#f0fdf7" filter="url(#splash-shadow)" />
          <rect x="58" y="526" width="92" height="12" rx="6" fill="#065f46" />
          <rect x="58" y="546" width="56" height="8" rx="4" fill="#a7d9c4" />
          <rect x="268" y="524" width="64" height="26" rx="13" fill="url(#splash-ink)" />
          {ENTRIES.map(([name, note, amount, settled], i) => (
            <g key={i} transform={`translate(58 ${574 + i * 58})`}>
              <path d="M0 0h274" stroke="#d3efe2" strokeWidth="1.5" />
              <circle cx="17" cy="29" r="17" fill={settled ? '#a7f3d0' : '#fde68a'} />
              {settled ? (
                <path d="m10 29.5 5 5 9.5-10.5" fill="none" stroke="#047857" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <path d="M17 20.5v9l5.5 3.5" fill="none" stroke="#b45309" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              )}
              <rect x="46" y="17" width={name} height="10" rx="5" fill="#1f5f4b" />
              <rect x="46" y="34" width={note} height="7" rx="3.5" fill="#b7dccd" />
              <rect x={274 - amount} y="23" width={amount} height="11" rx="5.5" fill={settled ? '#10b981' : '#f59e0b'} />
            </g>
          ))}
        </g>
      </g>
      <rect x="-400" y="660" width="1190" height="584" fill="url(#splash-shade)" />
    </svg>
  );
}
