import React from 'react';
import logoSvg from '../assets/careerra_logo.svg';

interface CareerraLogoProps {
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  textColor?: string;
}

const SIZE_MAP = {
  xs: 'h-7 w-7',
  sm: 'h-9 w-9',
  md: 'h-11 w-11',
  lg: 'h-16 w-16',
  xl: 'h-24 w-24',
};

export const CareerraLogo: React.FC<CareerraLogoProps> = ({
  className = '',
  size = 'md',
  showWordmark = false,
  textColor = 'text-slate-900',
}) => {
  const sizeClasses = SIZE_MAP[size] || SIZE_MAP.md;

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <img
        src={logoSvg}
        alt="Careerra Logo"
        className={`${sizeClasses} object-contain shrink-0`}
      />
      {showWordmark && (
        <span className={`text-xl font-black tracking-tight font-['Outfit'] ${textColor}`}>
          Careerra
        </span>
      )}
    </div>
  );
};
