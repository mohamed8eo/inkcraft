import React from 'react';

interface BrandMarkProps {
  className?: string;
}

/**
 * Inkcraft signature logo mark: angled fountain pen nib over a handwritten stroke
 * on a tactile ink-stamp tile with an offset gold stationery shadow.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ className = 'h-9 w-9' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <rect x="6" y="6" width="54" height="54" rx="14" fill="#ecd66d" />
    <rect x="3" y="3" width="54" height="54" rx="14" fill="#1e242b" stroke="#1e242b" strokeWidth="2" />
    <path
      d="M40 3h3a14 14 0 0 1 14 14v3"
      stroke="#fcf8e8"
      strokeOpacity="0.16"
      strokeWidth="1.5"
    />
    <g transform="translate(30 28) rotate(36)">
      <path
        d="M0 -18 C5.5 -9 10.5 -2.5 11.5 4.5 C9.2 6.8 6.8 8.8 5.8 11 L-5.8 11 C-6.8 8.8 -9.2 6.8 -11.5 4.5 C-10.5 -2.5 -5.5 -9 0 -18 Z"
        fill="#ecd66d"
      />
      <line x1="0" y1="-17" x2="0" y2="-1" stroke="#1e242b" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="0" cy="-0.5" r="2.8" fill="#1e242b" />
      <rect x="-6.5" y="13.5" width="13" height="3.8" rx="1.6" fill="#fcf8e8" />
    </g>
    <path
      d="M12 48.5 C19 46.2 26 49.8 34.5 47.4 C39.5 46 43.2 44.6 46 43.2"
      stroke="#fcf8e8"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
  </svg>
);
