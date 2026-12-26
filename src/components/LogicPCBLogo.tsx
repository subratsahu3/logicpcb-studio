import React from 'react';

interface LogoProps {
  size?: number;
  className?: string;
}

export const LogicPCBLogo: React.FC<LogoProps> = ({ size = 34, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
  >
    <defs>
      <linearGradient id="lp_bg" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#10b981" stopOpacity="0.92" />
        <stop offset="48%" stopColor="#0ea5e9" stopOpacity="0.9" />
        <stop offset="100%" stopColor="#6366f1" stopOpacity="0.95" />
      </linearGradient>
      <linearGradient id="lp_glass" x1="0" y1="0" x2="64" y2="42" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
        <stop offset="45%" stopColor="#ffffff" stopOpacity="0.08" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
      </linearGradient>
      <linearGradient id="lp_die" x1="20" y1="20" x2="44" y2="44" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0f172a" stopOpacity="0.92" />
        <stop offset="100%" stopColor="#020617" stopOpacity="0.98" />
      </linearGradient>
      <linearGradient id="lp_gold" x1="12" y1="12" x2="52" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="50%" stopColor="#eab308" />
        <stop offset="100%" stopColor="#ca8a04" />
      </linearGradient>
      <filter id="lp_glow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="2.2" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>

    {/* Apple-style squircle glass app icon */}
    <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#lp_bg)" />
    <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#lp_glass)" />
    <rect x="2.75" y="2.75" width="58.5" height="58.5" rx="15.25" stroke="white" strokeOpacity="0.38" strokeWidth="1.5" />

    {/* Gold PCB corner trace leads */}
    <path
      d="M12 22 H21 M12 32 H21 M12 42 H21 M43 22 H52 M43 32 H52 M43 42 H52 M22 12 V21 M32 12 V21 M42 12 V21 M22 43 V52 M32 43 V52 M42 43 V52"
      stroke="url(#lp_gold)"
      strokeWidth="2.4"
      strokeLinecap="round"
    />

    {/* Outer pad nodes */}
    <circle cx="11" cy="22" r="2.2" fill="#fef08a" />
    <circle cx="11" cy="42" r="2.2" fill="#fef08a" />
    <circle cx="53" cy="22" r="2.2" fill="#fef08a" />
    <circle cx="53" cy="42" r="2.2" fill="#fef08a" />
    <circle cx="32" cy="11" r="2.2" fill="#fef08a" />
    <circle cx="32" cy="53" r="2.2" fill="#fef08a" />

    {/* Central microchip silicon die */}
    <rect x="19" y="19" width="26" height="26" rx="6" fill="url(#lp_die)" stroke="white" strokeOpacity="0.35" strokeWidth="1.2" />

    {/* Inside die: sleek circuit pulse / logic symbol */}
    <path
      d="M24 34 H28 L31 27 L34 38 L37 31 H40"
      stroke="#34d399"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      filter="url(#lp_glow)"
    />
    {/* Pin-1 dot */}
    <circle cx="24" cy="24" r="1.7" fill="#38bdf8" />

    {/* Top liquid glass specular arc */}
    <path
      d="M14 9 H50 C55 9 57 14 55 18 C43 24 21 24 9 18 C7 14 9 9 14 9Z"
      fill="white"
      fillOpacity="0.2"
    />
  </svg>
);
