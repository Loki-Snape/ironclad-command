// PLACEHOLDER GRAVE. To use a downloaded image later, replace the <svg> below with <img src="/your-grave-image.png" alt="Destroyed mech" className="w-12 h-12" /> and keep the props.

import React from 'react';

export default function Grave({ ownerColor }) {
  return (
    <div className="relative flex items-center justify-center w-[82%] aspect-square" title="Destroyed mech">
      <svg viewBox="0 0 48 48" className="w-full h-full" aria-label="Destroyed mech">
        <path d="M14 40 V20 C14 12 19 8 24 8 C29 8 34 12 34 20 V40 Z" fill="#4A5568" stroke="#718096" strokeWidth="1.5" />
        <line x1="24" y1="15" x2="24" y2="29" stroke="#A0AEC0" strokeWidth="2" strokeLinecap="round" />
        <line x1="18.5" y1="21" x2="29.5" y2="21" stroke="#A0AEC0" strokeWidth="2" strokeLinecap="round" />
        <rect x="9" y="40" width="30" height="4" rx="2" fill={ownerColor} opacity="0.8" />
      </svg>
    </div>
  );
}
