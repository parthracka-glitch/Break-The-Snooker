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
    emerald: 'bg-[#22C55E]/15 text-[#4ADE80] border border-[#22C55E]/30',
    amber: 'bg-[#F59E0B]/15 text-[#FBBF24] border border-[#F59E0B]/30',
    rose: 'bg-[#EF4444]/15 text-[#FCA5A5] border border-[#EF4444]/30',
    blue: 'bg-[#3B82F6]/15 text-[#60A5FA] border border-[#3B82F6]/30',
    purple: 'bg-[#94A3B8]/15 text-[#CBD5E1] border border-[#94A3B8]/25',
    slate: 'bg-[#6B7280]/15 text-[#9CA3AF] border border-[#6B7280]/30',
    gold: 'bg-[#E07A2F]/15 text-[#F29D5C] border border-[#E07A2F]/35',
    orange: 'bg-[#E07A2F]/15 text-[#F29D5C] border border-[#E07A2F]/35',
  };

  const dotColors = {
    emerald: 'bg-[#22C55E]',
    amber: 'bg-[#F59E0B]',
    rose: 'bg-[#EF4444]',
    blue: 'bg-[#3B82F6]',
    purple: 'bg-[#94A3B8]',
    slate: 'bg-[#6B7280]',
    gold: 'bg-[#E07A2F]',
    orange: 'bg-[#E07A2F]',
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
