import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'gold' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className,
  variant = 'primary',
  size = 'md',
  icon,
  disabled,
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center justify-center max-w-full min-w-0 whitespace-nowrap font-medium select-none transition-all duration-150 active:scale-[0.98] disabled:opacity-45 disabled:bg-[#1D2421] disabled:text-[#819189] disabled:border-[#26302C] disabled:shadow-none disabled:active:scale-100 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E07A2F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1110]';

  const sizeStyles = {
    sm: 'h-[38px] min-h-[38px] text-[13px] px-3.5 gap-1.5 rounded-[8px]',
    md: 'h-[42px] min-h-[42px] text-[13px] px-4 gap-2 rounded-[10px]',
    lg: 'h-[46px] min-h-[46px] text-[14px] px-5 gap-2.5 rounded-[10px]',
  };

  const variantStyles = {
    primary:
      'bg-[#155D43] hover:bg-[#1B7354] active:bg-[#0E3F2E] text-[#F1F5F3] border border-[#1E7A59]/70 font-semibold shadow-tcn-sm',
    secondary:
      'bg-[#1D2421] hover:bg-[#252E2A] active:bg-[#1A201E] text-[#F1F5F3] border border-[#2C3732] hover:border-[#3A4A43] font-medium',
    gold:
      'bg-[#E07A2F] hover:bg-[#EB8B43] active:bg-[#C96822] text-[#0E1110] border border-[#F29D5C]/40 font-semibold shadow-tcn-sm',
    danger:
      'bg-[#B91C1C] hover:bg-[#DC2626] active:bg-[#991B1B] text-[#FFFFFF] border border-[#EF4444]/40 font-semibold',
    ghost:
      'bg-transparent hover:bg-[#1D2421] text-[#9AA8A1] hover:text-[#F1F5F3] px-2.5',
    outline:
      'bg-transparent border border-[#2C3732] text-[#F1F5F3] hover:bg-[#1D2421] hover:border-[#3A4A43]',
  };

  return (
    <button
      className={twMerge(clsx(baseStyles, sizeStyles[size], variantStyles[variant], className))}
      disabled={disabled}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      {children}
    </button>
  );
};
