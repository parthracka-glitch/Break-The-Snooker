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
        isAc ? 'border-[#3B82F6]/25' : 'border-[#26302C]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`${compact ? 'w-6 h-6 rounded-[6px]' : 'w-7 h-7 rounded-[8px]'} flex items-center justify-center shrink-0 border ${
            isAc
              ? 'bg-[#3B82F6]/15 border-[#3B82F6]/35 text-[#60A5FA]'
              : 'bg-[#1D2421] border-[#2C3732] text-[#9AA8A1]'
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
          <h3 className={`${compact ? 'text-[12px]' : 'text-[14px]'} font-semibold text-[#F1F5F3]`}>
            {title}
          </h3>
          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-[#1D2421] border border-[#26302C] text-[#9AA8A1]">
            {count} {count === 1 ? 'table' : 'tables'}
          </span>
          {!compact && subtitle && (
            <span className="text-[11px] text-[#819189] tabular-nums hidden sm:inline">
              · {subtitle}
            </span>
          )}
        </div>
      </div>

      {showAvailabilityBadge && (
        <span
          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
            availableCount > 0
              ? 'bg-[#22C55E]/14 text-[#4ADE80] border border-[#22C55E]/25'
              : 'bg-[#EF4444]/12 text-[#FCA5A5] border border-[#EF4444]/25'
          }`}
        >
          {availableCount} free
        </span>
      )}
    </div>
  );
};
