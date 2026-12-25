import React from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'emerald' | 'amber' | 'rose' | 'blue' | 'purple' | 'slate' | 'gold' | 'orange';
  size?: 'sm' | 'md';
  dot?: boolean;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'slate',
  size = 'md',
  dot = false,
  className,
}) => {
  const variantStyles = {
    emerald: 'bg-[#16A765]/12 text-[#0F7B4B] border border-[#16A765]/28',
    amber: 'bg-[#E7A23B]/15 text-[#9A6311] border border-[#E7A23B]/32',
    rose: 'bg-[#E5485D]/11 text-[#C53045] border border-[#E5485D]/28',
    blue: 'bg-[#DCEFFA] text-[#1769AA] border border-[#C4DFEF]',
    purple: 'bg-[#E2F0F9] text-[#243B53] border border-[#D4E5F0]',
    slate: 'bg-[#E2F0F9] text-[#567C8E] border border-[#D4E5F0]',
    gold: 'bg-[#D9F1EF] text-[#1769AA] border border-[#B9E5F2]',
    orange: 'bg-[#D9F1EF] text-[#1769AA] border border-[#B9E5F2]',
  };

  const dotColors = {
    emerald: 'bg-[#16A765]',
    amber: 'bg-[#E7A23B]',
    rose: 'bg-[#E5485D]',
    blue: 'bg-[#2685B5]',
    purple: 'bg-[#49769F]',
    slate: 'bg-[#718096]',
    gold: 'bg-[#249C9A]',
    orange: 'bg-[#249C9A]',
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 rounded-[6px] font-semibold leading-tight tracking-[0.01em]',
    md: 'text-[12px] px-2.5 py-1 rounded-[8px] font-semibold leading-tight tracking-[0.01em]',
  };

  return (
    <span
      className={twMerge(
        clsx(
          'inline-flex items-center gap-1.5 whitespace-nowrap',
          variantStyles[variant],
          sizeStyles[size],
          className
        )
      )}
    >
      {dot && <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', dotColors[variant])} aria-hidden="true" />}
      {children}
    </span>
  );
};
