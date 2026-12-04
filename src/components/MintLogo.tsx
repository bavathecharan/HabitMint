import React from 'react';

interface MintLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  variant?: 'brand' | 'minty';
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
};

export const MintLogo: React.FC<MintLogoProps> = ({
  size = 'sm',
  variant = 'brand',
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const gradId = `mint-leaf-grad-${uid}`;
  const coinGradId = `mint-coin-grad-${uid}`;

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${SIZE_MAP[size]} shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={coinGradId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#162221" />
          <stop offset="100%" stopColor="#0B0D11" />
        </linearGradient>
        <linearGradient id={gradId} x1="10" y1="8" x2="31" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="52%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>

      {/* Minted Coin / Medallion Backing */}
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx={variant === 'minty' ? 12 : 18}
        fill={`url(#${coinGradId})`}
        stroke="#10B981"
        strokeOpacity="0.55"
        strokeWidth="1.5"
      />

      {/* Inner Minted Coin Ring (brand) */}
      {variant === 'brand' && (
        <circle
          cx="20"
          cy="20"
          r="14.5"
          stroke="#34D399"
          strokeOpacity="0.22"
          strokeWidth="1"
          strokeDasharray="2 2.5"
        />
      )}

      {/* Primary Sculpted Mint Leaf */}
      <path
        d="M28.5 10.5C21.2 10.5 15.2 14.3 13.4 20.6C12.7 23 13.1 25.5 14.5 27.2C16.2 28.4 18.8 28.8 21.3 28C27.4 26.1 30.2 19.6 28.5 10.5Z"
        fill={`url(#${gradId})`}
      />

      {/* Companion Fresh Mint Sprout Leaf */}
      <path
        d="M11.2 14.2C14.8 14.2 17.6 16.4 18 19.9C15.1 20.8 12.1 19.3 11.2 14.2Z"
        fill="#34D399"
        fillOpacity="0.88"
      />

      {/* Crisp Mint Leaf Midrib & Veins */}
      <path
        d="M13 28.5C16.2 25.2 20.8 19.6 26.2 13.6"
        stroke="#ECFDF5"
        strokeOpacity="0.85"
        strokeWidth="1.45"
        strokeLinecap="round"
      />
      <path
        d="M18.6 22.3L22.2 21.8M21.6 18.9L24.5 18.5"
        stroke="#ECFDF5"
        strokeOpacity="0.55"
        strokeWidth="1.15"
        strokeLinecap="round"
      />

      {/* Minty Sparkle Accent */}
      {variant === 'minty' && (
        <path
          d="M31.2 7.5L31.9 9.3L33.7 10L31.9 10.7L31.2 12.5L30.5 10.7L28.7 10L30.5 9.3L31.2 7.5Z"
          fill="#A7F3D0"
        />
      )}
    </svg>
  );
};
