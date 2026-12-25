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
    'inline-flex items-center justify-center max-w-full min-w-0 whitespace-nowrap font-medium select-none transition-all duration-150 active:scale-[0.98] disabled:opacity-60 disabled:bg-[#E2F0F9] disabled:text-[#71869A] disabled:border-[#D4E5F0] disabled:shadow-none disabled:active:scale-100 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2685B5] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FFFFFF]';

  const sizeStyles = {
    sm: 'h-[38px] min-h-[38px] text-[13px] px-3.5 gap-1.5 rounded-[8px]',
    md: 'h-[42px] min-h-[42px] text-[13px] px-4 gap-2 rounded-[10px]',
    lg: 'h-[46px] min-h-[46px] text-[14px] px-5 gap-2.5 rounded-[10px]',
  };

  const variantStyles = {
    primary:
      'bg-[#1769AA] hover:bg-[#10243A] active:bg-[#0A568F] text-[#FFFFFF] border border-[#1769AA] font-semibold shadow-tcn-sm',
    secondary:
      'bg-[#DCEFFA] hover:bg-[#D1EAF7] active:bg-[#B9E5F2] text-[#1769AA] border border-[#C4DFEF] font-medium',
    gold:
      'bg-[#1769AA] hover:bg-[#10243A] active:bg-[#0A568F] text-[#FFFFFF] border border-[#1769AA] font-semibold shadow-tcn-sm',
    danger:
      'bg-[#E5485D] hover:bg-[#C53045] active:bg-[#A82336] text-[#FFFFFF] border border-[#E5485D] font-semibold',
    ghost:
      'bg-transparent hover:bg-[#EAF5FC] text-[#2685B5] hover:text-[#10243A] px-2.5',
    outline:
      'bg-transparent border border-[#B9D3E4] text-[#1769AA] hover:bg-[#EAF5FC] hover:border-[#2685B5] font-medium',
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
