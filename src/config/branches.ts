import { BranchId, BranchInfo } from '../types/branch.types';

export const DEFAULT_BRANCH_ID: BranchId = 'katraj';

export const BRANCHES: BranchInfo[] = [
  {
    id: 'katraj',
    name: 'BREAK – Katraj',
    shortName: 'Katraj',
    area: 'Katraj (Near ISKCON Temple)',
    address: 'Near ISKCON Temple, Katraj, Pune',
    code: 'KTJ',
    phone: '+91 98230 11001',
  },
  {
    id: 'gangadham',
    name: 'BREAK – Gangadham',
    shortName: 'Gangadham',
    area: 'Gangadham, Pune',
    address: 'Gangadham, Market Yard Road, Pune',
    code: 'GNG',
    phone: '+91 98230 11002',
  },
  {
    id: 'camp',
    name: 'BREAK – Camp',
    shortName: 'Camp',
    area: 'Camp, Pune',
    address: 'Camp, MG Road Area, Pune',
    code: 'CMP',
    phone: '+91 98230 11003',
  },
];

export const BRANCH_MAP: Record<BranchId, BranchInfo> = {
  katraj: BRANCHES[0],
  gangadham: BRANCHES[1],
  camp: BRANCHES[2],
};

export function isValidBranchId(value: unknown): value is BranchId {
  return value === 'katraj' || value === 'gangadham' || value === 'camp';
}

export function getBranchById(branchId?: string | null): BranchInfo {
  if (isValidBranchId(branchId)) {
    return BRANCH_MAP[branchId];
  }
  return BRANCH_MAP[DEFAULT_BRANCH_ID];
}
