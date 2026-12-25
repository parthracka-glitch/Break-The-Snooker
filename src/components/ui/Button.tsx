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
    'inline-flex items-center justify-center max-w-full min-w-0 whitespace-nowrap font-medium select-none transition-all duration-150 active:scale-[0.98] disabled:opacity-60 disabled:bg-[#E3ECF2] disabled:text-[#567C8E] disabled:border-[#C7D9E5] disabled:shadow-none disabled:active:scale-100 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#49769F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFFFF]';

  const sizeStyles = {
    sm: 'h-[38px] min-h-[38px] text-[13px] px-3.5 gap-1.5 rounded-[8px]',
    md: 'h-[42px] min-h-[42px] text-[13px] px-4 gap-2 rounded-[10px]',
    lg: 'h-[46px] min-h-[46px] text-[14px] px-5 gap-2.5 rounded-[10px]',
  };

  const variantStyles = {
    primary:
      'bg-[#0A4174] hover:bg-[#001D39] active:bg-[#001D39] text-[#FFFFFF] border border-[#0A4174] font-semibold shadow-tcn-sm',
    secondary:
      'bg-[#E3ECF2] hover:bg-[#C7D9E5] active:bg-[#BDD8E9] text-[#0A4174] border border-[#C7D9E5] font-medium',
    gold:
      'bg-[#0A4174] hover:bg-[#001D39] active:bg-[#001D39] text-[#FFFFFF] border border-[#0A4174] font-semibold shadow-tcn-sm',
    danger:
      'bg-[#DC2626] hover:bg-[#B91C1C] active:bg-[#991B1B] text-[#FFFFFF] border border-[#DC2626] font-semibold',
    ghost:
      'bg-transparent hover:bg-[#E3ECF2] text-[#49769F] hover:text-[#0A4174] px-2.5',
    outline:
      'bg-transparent border border-[#49769F] text-[#0A4174] hover:bg-[#E3ECF2] hover:border-[#0A4174] font-medium',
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
