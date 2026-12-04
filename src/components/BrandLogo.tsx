import React, { useState } from 'react';

interface BrandLogoProps {
  name: string;
  logoUrl: string;
  secondaryLogoUrl?: string;
  monogram: string;
  accentHex: string;
  sizeClass?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  name,
  logoUrl,
  secondaryLogoUrl,
  monogram,
  accentHex,
  sizeClass = 'w-11 h-11',
}) => {
  const [sourceIndex, setSourceIndex] = useState<0 | 1 | 2>(0);

  const activeUrl =
    sourceIndex === 0 ? logoUrl : sourceIndex === 1 && secondaryLogoUrl ? secondaryLogoUrl : null;

  const handleError = () => {
    if (sourceIndex === 0 && secondaryLogoUrl) {
      setSourceIndex(1);
    } else {
      setSourceIndex(2);
    }
  };

  if (!activeUrl) {
    return (
      <div
        className={`${sizeClass} rounded-lg flex items-center justify-center shrink-0 font-display font-bold text-xs tracking-tight border border-white/10`}
        style={{
          backgroundColor: `${accentHex}22`,
          color: accentHex,
        }}
        aria-label={name}
      >
        {monogram}
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-lg flex items-center justify-center shrink-0 bg-[#0B0D11] border border-white/10 p-1.5 overflow-hidden`}
    >
      <img
        src={activeUrl}
        alt={`${name} logo`}
        referrerPolicy="no-referrer"
        onError={handleError}
        className="w-full h-full object-contain rounded-sm"
        loading="lazy"
      />
    </div>
  );
};
