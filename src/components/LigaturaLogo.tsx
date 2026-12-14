import React from 'react';

export interface LigaturaLogoProps {
  className?: string;
  size?: number;
  variant?: 'header' | 'card' | 'badge' | 'icon-only';
}

/**
 * Фирменный логотип системы «ligatura»:
 * Строгий геометрический знак сварного стыка / соединения труб (лигатуры) и имя «ligatura».
 */
export const LigaturaLogo: React.FC<LigaturaLogoProps> = ({
  className = '',
  size = 38,
  variant = 'header',
}) => {
  const isHeader = variant === 'header';
  const isIconOnly = variant === 'icon-only';

  const iconColor = isHeader ? '#ffffff' : '#1e3799';
  const accentColor = isHeader ? '#93c5fd' : '#3b82f6';
  const textColor = isHeader ? 'text-white' : 'text-[#1e3799]';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ color: iconColor }}
        >
          {/* Строгий технический контур */}
          <rect
            x="4"
            y="4"
            width="56"
            height="56"
            rx="10"
            stroke="currentColor"
            strokeWidth="3.5"
            strokeOpacity="0.28"
          />
          {/* Левый и правый торцы труб (свариваемые элементы) */}
          <path
            d="M14 21H25.5C27.4 21 29 22.6 29 24.5V39.5C29 41.4 27.4 43 25.5 43H14"
            stroke="currentColor"
            strokeWidth="4.2"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          <path
            d="M50 21H38.5C36.6 21 35 22.6 35 24.5V39.5C35 41.4 36.6 43 38.5 43H50"
            stroke="currentColor"
            strokeWidth="4.2"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          {/* Ось сварного шва / лигатура соединения */}
          <line
            x1="32"
            y1="14"
            x2="32"
            y2="50"
            stroke={accentColor}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Усиление шва (точка сплавления) */}
          <circle cx="32" cy="32" r="4.5" fill="currentColor" />
        </svg>
      </div>

      {!isIconOnly && (
        <span
          className={`font-century-gothic font-bold lowercase tracking-[0.04em] leading-none ${textColor}`}
          style={{ fontSize: Math.max(18, Math.round(size * 0.56)) }}
        >
          ligatura
        </span>
      )}
    </div>
  );
};
