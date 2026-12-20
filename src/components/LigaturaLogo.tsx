import React from 'react';

export interface LigaturaLogoProps {
  className?: string;
  size?: number;
  variant?: 'header' | 'card' | 'badge' | 'icon-only';
  showSubtitle?: boolean;
  inverted?: boolean;
}

/**
 * Фирменный логотип системы «ligatura» (Вариант 03 — «Кольцевой шов»):
 * Геометрическое сечение трубы с разрывами и встроенной монограммой «L».
 */
export const LigaturaLogo: React.FC<LigaturaLogoProps> = ({
  className = '',
  size = 36,
  variant = 'header',
  showSubtitle = false,
  inverted = false,
}) => {
  const isHeader = variant === 'header';
  const isIconOnly = variant === 'icon-only';

  const iconColor = isHeader || inverted ? '#ffffff' : '#005fb8';
  const textColor = isHeader ? 'text-white' : 'text-[#0f294a]';
  const subtitleColor = isHeader ? 'text-white/80' : 'text-slate-600';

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
          {/* Внешний кольцевой контур трубы с чистыми технологическими разрывами под «L» */}
          <path
            d="M38.77 16.02 A20 20 0 0 1 48.27 25.87"
            stroke="currentColor"
            strokeWidth="4.6"
            strokeLinecap="butt"
          />
          <path
            d="M48.27 42.13 A20 20 0 1 1 21.23 16.02"
            stroke="currentColor"
            strokeWidth="4.6"
            strokeLinecap="butt"
          />
          {/* Внутренний проходной контур (ось сварного стыка) */}
          <circle
            cx="30"
            cy="34"
            r="5.5"
            stroke="currentColor"
            strokeWidth="4.6"
          />
          {/* Вертикальный и горизонтальный лучи монограммы «L» */}
          <path
            d="M30 6 V28.5 M35.5 34 H58"
            stroke="currentColor"
            strokeWidth="4.6"
            strokeLinecap="butt"
          />
        </svg>
      </div>

      {!isIconOnly && (
        <div className="flex flex-col justify-center">
          <span
            className={`font-century-gothic font-bold lowercase tracking-[0.02em] leading-none ${textColor}`}
            style={{ fontSize: Math.max(18, Math.round(size * 0.6)) }}
          >
            ligatura
          </span>
          {showSubtitle && (
            <span
              className={`mt-1 text-[9px] font-medium uppercase tracking-[0.08em] leading-none ${subtitleColor}`}
            >
              Учёт сварных стыков трубопроводов
            </span>
          )}
        </div>
      )}
    </div>
  );
};
