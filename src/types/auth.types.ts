import { BranchId, BranchInfo, BranchScope } from './branch.types';

export type UserRole = 'super_admin' | 'admin' | 'staff';

export interface StaffUser {
  id: string;
  name: string;
  initials: string;
  role: UserRole;
  branchId: BranchScope; // 'all' for super_admin (Main Owner), specific BranchId for admin/staff
  designation: string;
  shift: string;
  pin?: string; // Deprecated: never persisted in plaintext or rendered in UI
  pinHash?: string; // Salted PBKDF2-SHA256 digest
  pinSalt?: string; // Per-account random salt (hex)
  username?: string;
  phone?: string;
  active?: boolean;
  lastLoginAt?: string;
  createdAt?: string;
}

export interface AuthSession {
  userId: string;
  role: UserRole;
  branchId: BranchScope;
  token?: string; // Opaque server token when Supabase Edge Function is active
  expiresAt: string;
  createdAt: string;
}

export interface TerminalPins {
  admin: string;
  staff: string;
}

export interface AuthContextType {
  currentUser: StaffUser | null;
  session: AuthSession | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isStaff: boolean;
  assignedBranchId: BranchScope;
  activeBranchId: BranchId;
  activeBranch: BranchInfo;
  accessibleBranches: BranchInfo[];
  switchBranch: (branchId: BranchId) => boolean;
  pins: TerminalPins;
  staffList: StaffUser[];
  addStaffMember: (input: {
    name: string;
    role: UserRole;
    branchId?: BranchScope;
    designation: string;
    shift: string;
    pin: string;
    phone?: string;
    username?: string;
  }) => Promise<{ success: boolean; error?: string; staff?: StaffUser }>;
  updateStaffMember: (
    id: string,
    updates: Partial<Omit<StaffUser, 'id'>> & { newPin?: string }
  ) => Promise<{ success: boolean; error?: string }>;
  upsertBranchAdmin: (input: {
    branchId: BranchId;
    name: string;
    username: string;
    phone?: string;
    designation?: string;
    newPin?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  resetUserPin: (id: string, newPin: string) => Promise<{ success: boolean; error?: string }>;
  deleteStaffMember: (id: string) => { success: boolean; error?: string };
  verifyAdminPin: (enteredPin: string) => Promise<boolean>;
  loginWithPin: (
    pin: string,
    expectedRole?: UserRole,
    targetBranchId?: BranchId
  ) => Promise<{ success: boolean; error?: string }>;
  loginWithCredentials: (role: UserRole, secret: string) => Promise<boolean>;
  updatePins: (newPins: { admin?: string; staff?: string }) => Promise<{ success: boolean; error?: string }>;
  resetPinsToDefault: () => Promise<void>;
  logout: () => void;
  authError: string | null;
  clearError: () => void;
  lockoutSecondsRemaining: number;
  failedAttempts: number;
}
