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
    emerald: 'bg-[#16A34A]/10 text-[#15803D] border border-[#16A34A]/25',
    amber: 'bg-[#D97706]/10 text-[#92400E] border border-[#D97706]/25',
    rose: 'bg-[#DC2626]/10 text-[#B91C1C] border border-[#DC2626]/25',
    blue: 'bg-[#E3ECF2] text-[#0A4174] border border-[#C7D9E5]',
    purple: 'bg-[#E3ECF2] text-[#2F4157] border border-[#C7D9E5]',
    slate: 'bg-[#E3ECF2] text-[#2F4157] border border-[#C7D9E5]',
    gold: 'bg-[#BDD8E9]/55 text-[#0A4174] border border-[#C7D9E5]',
    orange: 'bg-[#BDD8E9]/55 text-[#0A4174] border border-[#C7D9E5]',
  };

  const dotColors = {
    emerald: 'bg-[#16A34A]',
    amber: 'bg-[#D97706]',
    rose: 'bg-[#DC2626]',
    blue: 'bg-[#49769F]',
    purple: 'bg-[#567C8E]',
    slate: 'bg-[#567C8E]',
    gold: 'bg-[#4E8EA2]',
    orange: 'bg-[#4E8EA2]',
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
