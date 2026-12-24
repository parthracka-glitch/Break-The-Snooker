export type BranchId = 'katraj' | 'gangadham' | 'camp';

export type BranchScope = BranchId | 'all';

export interface BranchBillingConfig {
  poolRatePerHour: number;
  snookerRatePerHour: number;
  billingMode: 'exact_seconds' | 'per_minute';
  gracePeriodSeconds: number;
  operatingStartHour: number; // 12 = 12:00 PM
  operatingEndHour: number;   // 4 = 04:00 AM next calendar day
  timezone: string;           // 'Asia/Kolkata'
  currency: 'INR';
  precisionDecimals: 0 | 2;
  counterStaffCount?: number;
}

export interface BranchInfo {
  id: BranchId;
  name: string;
  shortName: string;
  area: string;
  address: string;
  code: string;
  phone: string;
  billingConfig?: BranchBillingConfig;
}
