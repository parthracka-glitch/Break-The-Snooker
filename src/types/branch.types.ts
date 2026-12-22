export type BranchId = 'katraj' | 'gangadham' | 'camp';

export type BranchScope = BranchId | 'all';

export interface BranchInfo {
  id: BranchId;
  name: string;
  shortName: string;
  area: string;
  address: string;
  code: string;
  phone: string;
}
