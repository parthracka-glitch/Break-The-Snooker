import React from 'react';
import { Snowflake, Wind } from 'lucide-react';
import { TableArea } from '../../types/table.types';

interface TableAreaHeaderProps {
  area: TableArea;
  title: string;
  count: number;
  availableCount?: number;
  subtitle?: string;
  compact?: boolean;
  showAvailabilityBadge?: boolean;
}

export const TableAreaHeader: React.FC<TableAreaHeaderProps> = ({
  area,
  title,
  count,
  availableCount = 0,
  subtitle,
  compact = false,
  showAvailabilityBadge = true,
}) => {
  const isAc = area === 'ac';
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 pb-2 border-b ${
        isAc ? 'border-[#C4DFEF]' : 'border-[#D4E5F0]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`${compact ? 'w-6 h-6 rounded-[6px]' : 'w-7 h-7 rounded-[8px]'} flex items-center justify-center shrink-0 border ${
            isAc
              ? 'bg-[#DCEFFA] border-[#B9E5F2] text-[#1769AA]'
              : 'bg-[#D9F1EF] border-[#B9E5F2] text-[#249C9A]'
          }`}
          aria-hidden="true"
        >
          {isAc ? (
            <Snowflake className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          ) : (
            <Wind className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          )}
        </span>
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          <h3 className={`${compact ? 'text-[12px]' : 'text-[14px]'} font-semibold text-[#10243A]`}>
            {title}
          </h3>
          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-[#DCEFFA] border border-[#C4DFEF] text-[#1769AA]">
            {count} {count === 1 ? 'table' : 'tables'}
          </span>
          {!compact && subtitle && (
            <span className="text-[11px] text-[#567C8E] tabular-nums hidden sm:inline">
              · {subtitle}
            </span>
          )}
        </div>
      </div>

      {showAvailabilityBadge && (
        <span
          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
            availableCount > 0
              ? 'bg-[#16A765]/12 text-[#0F7B4B] border border-[#16A765]/28'
              : 'bg-[#E5485D]/11 text-[#C53045] border border-[#E5485D]/28'
          }`}
        >
          {availableCount} free
        </span>
      )}
    </div>
  );
};
