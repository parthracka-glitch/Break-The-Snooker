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
        isAc ? 'border-[#C7D9E5]' : 'border-[#E3ECF2]'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`${compact ? 'w-6 h-6 rounded-[6px]' : 'w-7 h-7 rounded-[8px]'} flex items-center justify-center shrink-0 border ${
            isAc
              ? 'bg-[#BDD8E9]/60 border-[#7BBDE8]/50 text-[#0A4174]'
              : 'bg-[#E3ECF2] border-[#C7D9E5] text-[#567C8E]'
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
          <h3 className={`${compact ? 'text-[12px]' : 'text-[14px]'} font-semibold text-[#001D39]`}>
            {title}
          </h3>
          <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-full bg-[#E3ECF2] border border-[#C7D9E5] text-[#2F4157]">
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
              ? 'bg-[#16A34A]/10 text-[#15803D] border border-[#16A34A]/25'
              : 'bg-[#DC2626]/10 text-[#B91C1C] border border-[#DC2626]/25'
          }`}
        >
          {availableCount} free
        </span>
      )}
    </div>
  );
};
