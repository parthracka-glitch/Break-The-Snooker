import React from 'react';

interface SkeletonProps {
  className?: string;
  variant?: 'text' | 'rectangular' | 'circular' | 'rounded';
  width?: string | number;
  height?: string | number;
  style?: React.CSSProperties;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  className = '',
  variant = 'rounded',
  width,
  height,
  style,
}) => {
  const variantClass = {
    text: 'rounded-[4px] h-4',
    rectangular: 'rounded-none',
    circular: 'rounded-full',
    rounded: 'rounded-[8px]',
  }[variant];

  return (
    <div
      className={`skeleton-shimmer ${variantClass} ${className}`}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: typeof height === 'number' ? `${height}px` : height,
        ...style,
      }}
      aria-hidden="true"
    />
  );
};

export const TableCardSkeleton: React.FC = () => (
  <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] overflow-hidden flex flex-col">
    <Skeleton height={140} variant="rectangular" className="w-full" />
    <div className="p-4 space-y-3">
      <div className="flex justify-between items-center">
        <Skeleton width={110} height={16} />
        <Skeleton width={68} height={22} className="rounded-full" />
      </div>
      <Skeleton width={140} height={12} />
      <Skeleton height={38} className="w-full rounded-[8px]" />
    </div>
  </div>
);

export const FloorPlanSkeleton: React.FC = () => (
  <div className="space-y-5">
    <div className="flex flex-wrap justify-between gap-3">
      <Skeleton width={220} height={38} />
      <Skeleton width={180} height={38} />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <TableCardSkeleton key={i} />
      ))}
    </div>
  </div>
);

export const DashboardSkeleton: React.FC = () => (
  <div className="space-y-6">
    <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="bg-[#FFFFFF] p-4 rounded-[14px] border border-[#E2F0F9] space-y-3">
          <Skeleton width={90} height={13} />
          <Skeleton width={120} height={26} />
          <Skeleton width={110} height={11} />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <TableCardSkeleton key={i} />
      ))}
    </div>
  </div>
);

export const CafePOSSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
    <div className="lg:col-span-8 space-y-4">
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} width={88} height={36} className="shrink-0" />
        ))}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[12px] p-3.5 space-y-2">
            <Skeleton width="80%" height={14} />
            <Skeleton width="45%" height={18} />
          </div>
        ))}
      </div>
    </div>
    <div className="lg:col-span-4 bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4 space-y-3">
      <Skeleton width={120} height={18} />
      <Skeleton height={42} />
      <Skeleton height={42} />
      <Skeleton height={44} />
    </div>
  </div>
);

export const KitchenOrdersSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
    {Array.from({ length: 3 }).map((_, i) => (
      <div key={i} className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4 space-y-3">
        <Skeleton width={110} height={16} />
        <Skeleton height={92} />
        <Skeleton height={92} />
      </div>
    ))}
  </div>
);

export const CustomerListSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    {Array.from({ length: 6 }).map((_, i) => (
      <div key={i} className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-5 space-y-3">
        <Skeleton width={140} height={16} />
        <Skeleton width={100} height={12} />
        <Skeleton height={54} />
      </div>
    ))}
  </div>
);

export const TransactionHistorySkeleton: React.FC = () => (
  <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] overflow-hidden divide-y divide-[#E2F0F9]">
    {Array.from({ length: 6 }).map((_, i) => (
      <div key={i} className="p-4 flex justify-between items-center">
        <Skeleton width={180} height={16} />
        <Skeleton width={80} height={16} />
      </div>
    ))}
  </div>
);

export const RevenueReportsSkeleton: React.FC = () => (
  <div className="space-y-5">
    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-4 space-y-2">
          <Skeleton width={90} height={12} />
          <Skeleton width={120} height={26} />
        </div>
      ))}
    </div>
    <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-5">
      <Skeleton height={240} />
    </div>
  </div>
);

export const TableStudioSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
    {Array.from({ length: 6 }).map((_, i) => (
      <div key={i} className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-5 space-y-3">
        <Skeleton width={120} height={16} />
        <Skeleton width={160} height={12} />
        <Skeleton height={38} />
      </div>
    ))}
  </div>
);

export const BookingManagerSkeleton: React.FC = () => (
  <div className="space-y-4">
    <Skeleton height={60} className="w-full rounded-[14px]" />
    <div className="bg-[#FFFFFF] border border-[#E2F0F9] rounded-[14px] p-5 space-y-3">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} height={42} />
      ))}
    </div>
  </div>
);
