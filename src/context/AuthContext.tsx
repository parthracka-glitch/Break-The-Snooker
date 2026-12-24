import React, { createContext, useContext, useState, useMemo, useEffect, useCallback } from 'react';
import { StaffUser, UserRole, AuthContextType, AuthSession, TerminalPins } from '../types/auth.types';
import { BranchId, BranchScope } from '../types/branch.types';
import { BRANCHES, DEFAULT_BRANCH_ID, getBranchById, isValidBranchId } from '../config/branches';
import { getActiveBranchId, loadFromStorage, saveToStorage, setActiveBranchId } from '../utils/storage';
import { generateEntityId } from '../utils/formatters';
import { hashPin, verifyPinHash } from '../utils/cryptoPin';
import { appendAuditLog } from '../utils/auditLog';
import { getSupabaseClient } from '../services/supabaseClient';
import { dbService } from '../services/db';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8-hour shift session expiry
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;
const LOCKOUT_KEY = 'brk_auth_lockout';
const SESSION_KEY = 'brk_auth_session';

// Retained solely as empty sentinel interface for backward compatibility; no plaintext PINs persisted
export const DEFAULT_TERMINAL_PINS: TerminalPins = {
  admin: '',
  staff: '',
};

interface SeedDef {
  id: string;
  name: string;
  initials: string;
  role: UserRole;
  branchId: BranchScope;
  designation: string;
  shift: string;
  username: string;
  pinHash: string;
  pinSalt: string;
}

// Precomputed salted PBKDF2-SHA256 digests (100,000 iterations) for local offline bootstrap.
// Zero plaintext PINs are embedded in frontend source or bundles.
const DEFAULT_SEED_ACCOUNTS: SeedDef[] = [
  {
    id: 'usr-admin-01',
    name: 'Main Owner',
    initials: 'MO',
    role: 'super_admin',
    branchId: 'all',
    designation: 'Owner & Super Admin (All 3 Branches)',
    shift: 'All Branches · Pune HQ',
    username: 'owner',
    pinSalt: 'efb28aedca2ca4e435eb8d87b7e96c17',
    pinHash: 'pbkdf2$100000$b281805ce5dc678ffb7216085da919146ade1729b75c0acee22b10e9e021e52c',
  },
  {
    id: 'usr-katraj-admin',
    name: 'Katraj Manager',
    initials: 'KM',
    role: 'admin',
    branchId: 'katraj',
    designation: 'Branch Admin · Katraj',
    shift: 'All Shifts · Katraj',
    username: 'katraj_admin',
    pinSalt: 'd66639ca7158f0d73462ffdca813c516',
    pinHash: 'pbkdf2$100000$3cdb4653df55820b5aaad21d5c07046cdbe166f063e638f4be3310cd96b1dc0f',
  },
  {
    id: 'usr-staff-01',
    name: 'Katraj Steward 1',
    initials: 'K1',
    role: 'staff',
    branchId: 'katraj',
    designation: 'Counter Staff 1 · Katraj',
    shift: '12:00 PM – 04:00 AM · Katraj',
    username: 'katraj_staff',
    pinSalt: '9849e9e60ba126d727d4270751a8f4ea',
    pinHash: 'pbkdf2$100000$83a3cc7a966caa3862e0bbd73f8f7452226148614d00425e6dbd7ab70d47a3f8',
  },
  {
    id: 'usr-staff-02',
    name: 'Katraj Steward 2',
    initials: 'K2',
    role: 'staff',
    branchId: 'katraj',
    designation: 'Counter Staff 2 · Katraj',
    shift: '12:00 PM – 04:00 AM · Katraj',
    username: 'katraj_staff_2',
    pinSalt: 'ea3f3638ab0e57068ddeea3981d3ceb1',
    pinHash: 'pbkdf2$100000$26e979796b44b30bddb72279a1a569d8ff7c225f902e78c70ed9679c27e656f2',
  },
  {
    id: 'usr-gangadham-admin',
    name: 'Gangadham Manager',
    initials: 'GM',
    role: 'admin',
    branchId: 'gangadham',
    designation: 'Branch Admin · Gangadham',
    shift: 'All Shifts · Gangadham',
    username: 'gangadham_admin',
    pinSalt: 'a087207453213e53038b3155eec8fc5c',
    pinHash: 'pbkdf2$100000$879f136ea9961bde4eb9f9b25fd0f76520373046be88f14dd2399715dbc5da7f',
  },
  {
    id: 'usr-gangadham-staff',
    name: 'Gangadham Steward',
    initials: 'GS',
    role: 'staff',
    branchId: 'gangadham',
    designation: 'Floor Steward (Staff)',
    shift: 'Morning & Evening · Gangadham',
    username: 'gangadham_staff',
    pinSalt: '31b92981fa1f26e7417f5febc8de9f2b',
    pinHash: 'pbkdf2$100000$d299a9d42a8f1ba09b24fe72e97cf2de70973dce438815ee28e7f9fe7b40ba6d',
  },
  {
    id: 'usr-camp-admin',
    name: 'Camp Manager',
    initials: 'CM',
    role: 'admin',
    branchId: 'camp',
    designation: 'Branch Admin · Camp',
    shift: 'All Shifts · Camp',
    username: 'camp_admin',
    pinSalt: '0612af571149131c78fb0969a4b50c4a',
    pinHash: 'pbkdf2$100000$70475b3e3e2b19fdd6626c5b916074978242eaa9a95404bafe1cc7aa32faf78f',
  },
  {
    id: 'usr-camp-staff',
    name: 'Camp Steward',
    initials: 'CS',
    role: 'staff',
    branchId: 'camp',
    designation: 'Floor Steward (Staff)',
    shift: 'Morning & Evening · Camp',
    username: 'camp_staff',
    pinSalt: 'facf83e2b4a2c738bdcbd08cdd795208',
    pinHash: 'pbkdf2$100000$396c01c7dac0cfc987a76735e2e084b5e7810cfff1d44b75328c4eb2474ce55c',
  },
];

interface LockoutState {
  failedAttempts: number;
  lockedUntil: number;
}

function loadLockout(): LockoutState {
  if (typeof window === 'undefined') return { failedAttempts: 0, lockedUntil: 0 };
  try {
    const raw = localStorage.getItem(LOCKOUT_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw);
    return {
      failedAttempts: Number(parsed?.failedAttempts) || 0,
      lockedUntil: Number(parsed?.lockedUntil) || 0,
    };
  } catch {
    return { failedAttempts: 0, lockedUntil: 0 };
  }
}

function saveLockout(state: LockoutState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCKOUT_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function stripPlaintextPin(user: StaffUser): StaffUser {
  const { pin: _omit, ...rest } = user;
  return {
    ...rest,
    branchId:
      user.id === 'usr-admin-01' || user.role === 'super_admin'
        ? 'all'
        : isValidBranchId(user.branchId)
        ? user.branchId
        : DEFAULT_BRANCH_ID,
    role: user.id === 'usr-admin-01' ? 'super_admin' : user.role,
  };
}

async function buildSeedRoster(): Promise<StaffUser[]> {
  return DEFAULT_SEED_ACCOUNTS.map((s) => ({
    id: s.id,
    name: s.name,
    initials: s.initials,
    role: s.role,
    branchId: s.branchId,
    designation: s.designation,
    shift: s.shift,
    username: s.username,
    pinHash: s.pinHash,
    pinSalt: s.pinSalt,
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  }));
}

async function migrateAndHydrateRoster(raw: StaffUser[]): Promise<StaffUser[]> {
  if (!Array.isArray(raw) || raw.length === 0) {
    return buildSeedRoster();
  }
  const migrated: StaffUser[] = [];
  for (const entry of raw) {
    if (entry.pinHash && entry.pinSalt) {
      migrated.push(stripPlaintextPin(entry));
    } else if (entry.pin && /^\d{4,6}$/.test(entry.pin)) {
      const { hash, salt } = await hashPin(entry.pin);
      migrated.push(stripPlaintextPin({ ...entry, pinHash: hash, pinSalt: salt }));
    } else {
      const seed = DEFAULT_SEED_ACCOUNTS.find((s) => s.id === entry.id);
      if (seed) {
        migrated.push(stripPlaintextPin({ ...entry, pinHash: seed.pinHash, pinSalt: seed.pinSalt }));
      }
    }
  }

  const existingIds = new Set(migrated.map((u) => u.id));
  for (const s of DEFAULT_SEED_ACCOUNTS) {
    if (!existingIds.has(s.id)) {
      migrated.push({
        id: s.id,
        name: s.name,
        initials: s.initials,
        role: s.role,
        branchId: s.branchId,
        designation: s.designation,
        shift: s.shift,
        username: s.username,
        pinHash: s.pinHash,
        pinSalt: s.pinSalt,
        active: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      });
    }
  }
  return migrated;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [staffList, setStaffList] = useState<StaffUser[]>(() => {
    const raw = loadFromStorage<StaffUser[]>('brk_staff_accounts', []);
    return Array.isArray(raw) ? raw.map(stripPlaintextPin) : [];
  });
  const [isHydratingRoster, setIsHydratingRoster] = useState(true);

  const [selectedBranchId, setSelectedBranchId] = useState<BranchId>(() => getActiveBranchId());

  const [session, setSession] = useState<AuthSession | null>(() => {
    const saved = loadFromStorage<AuthSession | null>(SESSION_KEY, null);
    if (!saved || !saved.expiresAt || new Date(saved.expiresAt).getTime() <= Date.now()) {
      return null;
    }
    return saved;
  });

  const [currentUser, setCurrentUser] = useState<StaffUser | null>(() => {
    const savedSession = loadFromStorage<AuthSession | null>(SESSION_KEY, null);
    if (!savedSession || !savedSession.expiresAt || new Date(savedSession.expiresAt).getTime() <= Date.now()) {
      return null;
    }
    const cached = loadFromStorage<StaffUser | null>('brk_current_user', null);
    if (!cached || cached.id !== savedSession.userId || cached.active === false) return null;
    const cleaned = stripPlaintextPin(cached);
    if (cleaned.role !== 'super_admin' && isValidBranchId(cleaned.branchId)) {
      setActiveBranchId(cleaned.branchId);
    }
    return cleaned;
  });

  const [authError, setAuthError] = useState<string | null>(null);
  const [lockout, setLockout] = useState<LockoutState>(() => loadLockout());
  const [lockoutSecondsRemaining, setLockoutSecondsRemaining] = useState<number>(0);

  // Hydrate hashed PIN roster once on mount (migrating any legacy plaintext PIN records cleanly)
  useEffect(() => {
    let active = true;
    const raw = loadFromStorage<StaffUser[]>('brk_staff_accounts', []);
    migrateAndHydrateRoster(raw).then((hydrated) => {
      if (!active) return;
      setStaffList(hydrated);
      saveToStorage('brk_staff_accounts', hydrated);
      setIsHydratingRoster(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persistent lockout countdown across reloads and new tabs
  useEffect(() => {
    const tick = () => {
      const latest = loadLockout();
      if (latest.lockedUntil > Date.now()) {
        setLockout(latest);
        setLockoutSecondsRemaining(Math.ceil((latest.lockedUntil - Date.now()) / 1000));
      } else {
        setLockoutSecondsRemaining(0);
        if (latest.lockedUntil > 0) {
          const reset = { failedAttempts: 0, lockedUntil: 0 };
          saveLockout(reset);
          setLockout(reset);
          setAuthError(null);
        }
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-expire authenticated session when shift TTL elapses
  useEffect(() => {
    if (!session || !currentUser) return;
    const checkExpiry = () => {
      if (new Date(session.expiresAt).getTime() <= Date.now()) {
        appendAuditLog({
          action: 'auth_logout',
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          branchId: currentUser.branchId,
          targetType: 'session',
          summary: 'Session expired automatically after shift timeout',
        });
        setCurrentUser(null);
        setSession(null);
        saveToStorage('brk_current_user', null);
        saveToStorage(SESSION_KEY, null);
        setAuthError('Your session expired. Please sign in again.');
      }
    };
    checkExpiry();
    const id = setInterval(checkExpiry, 30_000);
    return () => clearInterval(id);
  }, [session, currentUser]);

  const isSuperAdmin = currentUser?.role === 'super_admin';
  const assignedBranchId: BranchScope = isSuperAdmin
    ? 'all'
    : isValidBranchId(currentUser?.branchId)
    ? currentUser!.branchId
    : DEFAULT_BRANCH_ID;

  // Enforce branch isolation: Branch Admin / Staff CANNOT override activeBranchId via storage tampering
  const activeBranchId: BranchId = isSuperAdmin
    ? selectedBranchId
    : isValidBranchId(assignedBranchId)
    ? assignedBranchId
    : DEFAULT_BRANCH_ID;

  useEffect(() => {
    setActiveBranchId(activeBranchId);
  }, [activeBranchId]);

  useEffect(() => {
    if (!isHydratingRoster && staffList.length > 0) {
      saveToStorage('brk_staff_accounts', staffList.map(stripPlaintextPin));
    }
  }, [staffList, isHydratingRoster]);

  useEffect(() => {
    saveToStorage('brk_current_user', currentUser ? stripPlaintextPin(currentUser) : null);
  }, [currentUser]);

  useEffect(() => {
    saveToStorage(SESSION_KEY, session);
  }, [session]);

  // Sync staff roster from cloud when authenticated (never overwrite hashed digests with empty records)
  useEffect(() => {
    if (!currentUser) return;
    dbService.fetchStaffAccounts().then(async (remote) => {
      if (remote && remote.length > 0) {
        const hydrated = await migrateAndHydrateRoster(remote);
        setStaffList(hydrated);
      }
    });
    const unsub = dbService.onStaffChange(async (remote) => {
      if (remote && remote.length > 0) {
        const hydrated = await migrateAndHydrateRoster(remote);
        setStaffList(hydrated);
      }
    });
    return () => unsub();
  }, [currentUser?.id]);

  const switchBranch = useCallback(
    (branchId: BranchId): boolean => {
      if (!isSuperAdmin || !isValidBranchId(branchId)) {
        return false;
      }
      setActiveBranchId(branchId);
      setSelectedBranchId(branchId);
      return true;
    },
    [isSuperAdmin]
  );

  const registerFailure = (msg: string, attemptedRole?: string, attemptedBranch?: string) => {
    const latest = loadLockout();
    const nextAttempts = latest.failedAttempts + 1;
    const lockedUntil = nextAttempts >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCKOUT_DURATION_MS : 0;
    const nextState = { failedAttempts: nextAttempts, lockedUntil };
    saveLockout(nextState);
    setLockout(nextState);
    if (lockedUntil > 0) {
      setLockoutSecondsRemaining(Math.ceil(LOCKOUT_DURATION_MS / 1000));
    }
    setAuthError(
      lockedUntil > 0
        ? `Too many failed attempts. Locked for ${Math.ceil(LOCKOUT_DURATION_MS / 1000)}s.`
        : msg
    );
    appendAuditLog({
      action: 'auth_login_failed',
      actorId: 'anonymous',
      actorName: 'Anonymous',
      actorRole: attemptedRole || 'unknown',
      branchId: (attemptedBranch as BranchScope) || 'all',
      targetType: 'auth',
      summary: `Failed PIN attempt (${nextAttempts}/${MAX_FAILED_ATTEMPTS})`,
    });
  };

  const establishSession = (user: StaffUser, token?: string, expiresAt?: string) => {
    const nowIso = new Date().toISOString();
    const cleaned = stripPlaintextPin({ ...user, lastLoginAt: nowIso });
    const nextSession: AuthSession = {
      userId: cleaned.id,
      role: cleaned.role,
      branchId: cleaned.role === 'super_admin' ? 'all' : cleaned.branchId,
      token,
      expiresAt: expiresAt || new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      createdAt: nowIso,
    };

    const reset = { failedAttempts: 0, lockedUntil: 0 };
    saveLockout(reset);
    setLockout(reset);
    setLockoutSecondsRemaining(0);

    setStaffList((prev) => {
      const next = prev.map((u) => (u.id === cleaned.id ? cleaned : u));
      saveToStorage('brk_staff_accounts', next);
      dbService.syncStaffAccounts(next);
      return next;
    });

    if (cleaned.role !== 'super_admin' && isValidBranchId(cleaned.branchId)) {
      setActiveBranchId(cleaned.branchId);
      setSelectedBranchId(cleaned.branchId);
    }

    setSession(nextSession);
    setCurrentUser(cleaned);
    saveToStorage(SESSION_KEY, nextSession);
    saveToStorage('brk_current_user', cleaned);
    appendAuditLog({
      action: 'auth_login',
      actorId: cleaned.id,
      actorName: cleaned.name,
      actorRole: cleaned.role,
      branchId: cleaned.branchId,
      targetType: 'auth',
      targetId: cleaned.id,
      summary: `${cleaned.name} signed in (${cleaned.role})`,
    });
  };

  const ensureRosterReady = async (): Promise<StaffUser[]> => {
    if (staffList.some((u) => u.pinHash && u.pinSalt)) return staffList;
    const raw = loadFromStorage<StaffUser[]>('brk_staff_accounts', []);
    const hydrated = await migrateAndHydrateRoster(raw);
    setStaffList(hydrated);
    saveToStorage('brk_staff_accounts', hydrated);
    return hydrated;
  };

  const loginWithPin = async (
    enteredPin: string,
    expectedRole?: UserRole,
    targetBranchId?: BranchId
  ): Promise<{ success: boolean; error?: string }> => {
    setAuthError(null);
    const currentLock = loadLockout();
    if (currentLock.lockedUntil > Date.now()) {
      const secs = Math.ceil((currentLock.lockedUntil - Date.now()) / 1000);
      const err = `Too many failed attempts. Try again in ${secs}s.`;
      setAuthError(err);
      return { success: false, error: err };
    }

    const trimmed = enteredPin.trim();
    if (!/^\d{4,6}$/.test(trimmed)) {
      const err = 'Enter a valid numeric PIN (4–6 digits).';
      setAuthError(err);
      return { success: false, error: err };
    }

    // Cloud/production path: when Supabase is configured, fail closed if branch-auth is unreachable.
    // Never silently fall back to local bootstrap hashes during cloud deployments.
    const supabase = getSupabaseClient();
    if (supabase) {
      try {
        const edgeRole =
          expectedRole === 'admin' ? 'branch_admin' : expectedRole;
        const { data, error } = await supabase.functions.invoke('branch-auth', {
          body: {
            action: 'login',
            pin: trimmed,
            expectedRole: edgeRole,
            branchId: targetBranchId,
          },
        });
        if (!error && data?.success && data?.user) {
          establishSession(data.user as StaffUser, data.sessionToken, data.expiresAt);
          return { success: true };
        }
        if (data?.error) {
          registerFailure(data.error, expectedRole, targetBranchId);
          return { success: false, error: data.error };
        }
        const msg =
          error?.message && !error.message.includes('Edge Function returned a non-2xx')
            ? `Cloud authentication unavailable (${error.message}). Please try again.`
            : 'Cloud authentication service (branch-auth) rejected the request or is unavailable. Please try again.';
        setAuthError(msg);
        return { success: false, error: msg };
      } catch (err) {
        const detail = err instanceof Error ? err.message : 'network error';
        const msg = `Cloud authentication service unreachable (${detail}). Please check your connection and try again.`;
        setAuthError(msg);
        return { success: false, error: msg };
      }
    }

    const roster = await ensureRosterReady();
    const candidates = roster.filter((u) => {
      if (u.active === false) return false;
      if (expectedRole === 'super_admin' && u.role !== 'super_admin') return false;
      if (expectedRole === 'admin' && u.role !== 'admin') return false;
      if (expectedRole === 'staff' && u.role !== 'staff') return false;
      if (targetBranchId && u.role !== 'super_admin' && u.branchId !== targetBranchId) return false;
      return true;
    });

    for (const acc of candidates) {
      if (acc.pinHash && acc.pinSalt) {
        const ok = await verifyPinHash(trimmed, acc.pinHash, acc.pinSalt);
        if (ok) {
          establishSession(acc);
          return { success: true };
        }
      }
    }

    const msg =
      expectedRole === 'super_admin'
        ? 'Incorrect Super Admin PIN.'
        : expectedRole === 'admin'
        ? targetBranchId
          ? `Incorrect Branch Admin PIN for ${getBranchById(targetBranchId).shortName}.`
          : 'Incorrect Branch Admin PIN.'
        : expectedRole === 'staff'
        ? 'Incorrect Staff PIN.'
        : 'Incorrect PIN. Check your role tab and branch.';
    registerFailure(msg, expectedRole, targetBranchId);
    return { success: false, error: msg };
  };

  const loginWithCredentials = async (role: UserRole, secret: string): Promise<boolean> => {
    const res = await loginWithPin(secret, role);
    return res.success;
  };

  const verifyAdminPin = async (enteredPin: string): Promise<boolean> => {
    const trimmed = enteredPin.trim();
    if (!/^\d{4,6}$/.test(trimmed)) return false;
    const roster = await ensureRosterReady();
    const eligible = roster.filter(
      (u) =>
        u.active !== false &&
        (u.role === 'super_admin' || (u.role === 'admin' && u.branchId === activeBranchId))
    );
    for (const acc of eligible) {
      if (acc.pinHash && acc.pinSalt && (await verifyPinHash(trimmed, acc.pinHash, acc.pinSalt))) {
        return true;
      }
    }
    return false;
  };

  const isPinInUse = async (pin: string, roster: StaffUser[], excludeId?: string): Promise<boolean> => {
    for (const u of roster) {
      if (u.id === excludeId) continue;
      if (u.pinHash && u.pinSalt && (await verifyPinHash(pin, u.pinHash, u.pinSalt))) {
        return true;
      }
    }
    return false;
  };

  const addStaffMember = async (input: {
    name: string;
    role: UserRole;
    branchId?: BranchScope;
    designation: string;
    shift: string;
    pin: string;
    phone?: string;
    username?: string;
  }): Promise<{ success: boolean; error?: string; staff?: StaffUser }> => {
    const cleanName = input.name.trim();
    const cleanPin = input.pin.trim();
    if (!cleanName) return { success: false, error: 'Name is required.' };
    if (!/^\d{4,6}$/.test(cleanPin)) {
      return { success: false, error: 'PIN must be 4 to 6 numeric digits (0-9).' };
    }

    if (!isSuperAdmin) {
      if (input.role !== 'staff') {
        return {
          success: false,
          error: 'Only the Super Admin can create Branch Admin accounts.',
        };
      }
      if (input.branchId && input.branchId !== activeBranchId) {
        return {
          success: false,
          error: 'Branch Admins can only add staff to their own assigned branch.',
        };
      }
    }

    const roster = await ensureRosterReady();
    if (await isPinInUse(cleanPin, roster)) {
      return { success: false, error: 'That PIN is already assigned to another account. Choose a unique PIN.' };
    }

    const resolvedRole: UserRole =
      isSuperAdmin && input.role === 'super_admin'
        ? 'super_admin'
        : isSuperAdmin && input.role === 'admin'
        ? 'admin'
        : 'staff';

    const resolvedBranchId: BranchScope =
      resolvedRole === 'super_admin'
        ? 'all'
        : isSuperAdmin && isValidBranchId(input.branchId)
        ? input.branchId
        : activeBranchId;

    const { hash, salt } = await hashPin(cleanPin);
    const newStaff: StaffUser = {
      id: generateEntityId('usr'),
      name: cleanName,
      initials: computeInitials(cleanName),
      role: resolvedRole,
      branchId: resolvedBranchId,
      designation:
        input.designation.trim() ||
        (resolvedRole === 'super_admin'
          ? 'Main Owner'
          : resolvedRole === 'admin'
          ? `Branch Admin · ${getBranchById(resolvedBranchId).shortName}`
          : 'Floor Steward'),
      shift: input.shift.trim() || 'General Shift',
      username: input.username?.trim().toLowerCase() || undefined,
      pinHash: hash,
      pinSalt: salt,
      phone: input.phone?.trim() || undefined,
      active: true,
      createdAt: new Date().toISOString(),
    };

    const next = [...roster, newStaff];
    setStaffList(next);
    saveToStorage('brk_staff_accounts', next);
    dbService.syncStaffAccounts(next);
    appendAuditLog({
      action: 'admin_account_changed',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: resolvedBranchId,
      targetType: 'account',
      targetId: newStaff.id,
      summary: `Created ${resolvedRole} account: ${newStaff.name}`,
    });
    return { success: true, staff: newStaff };
  };

  const updateStaffMember = async (
    id: string,
    updates: Partial<Omit<StaffUser, 'id'>> & { newPin?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    const roster = await ensureRosterReady();
    const target = roster.find((u) => u.id === id);
    if (!target) return { success: false, error: 'Account not found.' };

    if (!isSuperAdmin) {
      if (target.role !== 'staff' || target.branchId !== activeBranchId) {
        return {
          success: false,
          error: 'Branch Admins can only manage staff assigned to their own branch.',
        };
      }
      if (updates.role && updates.role !== 'staff') {
        return { success: false, error: 'Only the Super Admin can change admin roles.' };
      }
      if (updates.branchId && updates.branchId !== activeBranchId) {
        return { success: false, error: 'Cannot reassign staff to another branch.' };
      }
    }

    let nextHash = target.pinHash;
    let nextSalt = target.pinSalt;
    const rawNewPin = (updates.newPin ?? updates.pin)?.trim();
    if (rawNewPin) {
      if (!/^\d{4,6}$/.test(rawNewPin)) {
        return { success: false, error: 'PIN must be 4 to 6 numeric digits.' };
      }
      if (await isPinInUse(rawNewPin, roster, id)) {
        return { success: false, error: 'That PIN is already assigned to another account.' };
      }
      const hashed = await hashPin(rawNewPin);
      nextHash = hashed.hash;
      nextSalt = hashed.salt;
    }

    const nextRole = updates.role ?? target.role;
    const nextActive = updates.active ?? target.active ?? true;
    const remainingOwners = roster.filter(
      (u) => u.id !== id && u.role === 'super_admin' && u.active !== false
    );
    if (target.role === 'super_admin' && (nextRole !== 'super_admin' || !nextActive) && remainingOwners.length === 0) {
      return { success: false, error: 'At least one active Super Admin account is required.' };
    }

    const nextName = updates.name !== undefined ? updates.name.trim() : target.name;
    const nextBranchId: BranchScope =
      nextRole === 'super_admin'
        ? 'all'
        : isSuperAdmin && isValidBranchId(updates.branchId)
        ? updates.branchId
        : isValidBranchId(target.branchId)
        ? target.branchId
        : activeBranchId;

    const { newPin: _np, pin: _p, ...safeUpdates } = updates;
    const updatedUser: StaffUser = stripPlaintextPin({
      ...target,
      ...safeUpdates,
      role: nextRole,
      branchId: nextBranchId,
      name: nextName || target.name,
      initials: computeInitials(nextName || target.name),
      pinHash: nextHash,
      pinSalt: nextSalt,
    });

    const next = roster.map((u) => (u.id === id ? updatedUser : u));
    setStaffList(next);
    saveToStorage('brk_staff_accounts', next);
    dbService.syncStaffAccounts(next);
    if (currentUser?.id === id) setCurrentUser(updatedUser);

    appendAuditLog({
      action: rawNewPin ? 'pin_reset' : 'admin_account_changed',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: nextBranchId,
      targetType: 'account',
      targetId: id,
      summary: rawNewPin
        ? `Updated account & rotated PIN for ${updatedUser.name}`
        : `Updated account ${updatedUser.name} (${updatedUser.active !== false ? 'active' : 'inactive'})`,
    });
    return { success: true };
  };

  const upsertBranchAdmin = async (input: {
    branchId: BranchId;
    name: string;
    username: string;
    phone?: string;
    designation?: string;
    newPin?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    if (!isSuperAdmin) {
      return { success: false, error: 'Only the Super Admin can manage Branch Admin accounts.' };
    }
    if (!isValidBranchId(input.branchId)) {
      return { success: false, error: 'Invalid branch ID.' };
    }
    const cleanName = input.name.trim();
    const cleanUsername = input.username.trim().toLowerCase();
    if (!cleanName || !cleanUsername) {
      return { success: false, error: 'Admin name and username are required.' };
    }

    const roster = await ensureRosterReady();
    const existing = roster.find((u) => u.role === 'admin' && u.branchId === input.branchId);
    if (existing) {
      return updateStaffMember(existing.id, {
        name: cleanName,
        username: cleanUsername,
        phone: input.phone?.trim() || undefined,
        designation: input.designation?.trim() || `Branch Admin · ${getBranchById(input.branchId).shortName}`,
        newPin: input.newPin?.trim() || undefined,
      });
    }

    if (!input.newPin || !/^\d{4,6}$/.test(input.newPin.trim())) {
      return { success: false, error: 'A 4 to 6 digit PIN is required when creating a new Branch Admin.' };
    }
    const res = await addStaffMember({
      name: cleanName,
      role: 'admin',
      branchId: input.branchId,
      username: cleanUsername,
      phone: input.phone,
      designation: input.designation?.trim() || `Branch Admin · ${getBranchById(input.branchId).shortName}`,
      shift: `All Shifts · ${getBranchById(input.branchId).shortName}`,
      pin: input.newPin.trim(),
    });
    return { success: res.success, error: res.error };
  };

  const resetUserPin = async (
    id: string,
    newPin: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isSuperAdmin) {
      return { success: false, error: 'Only the Super Admin can reset account PINs.' };
    }
    return updateStaffMember(id, { newPin });
  };

  const deleteStaffMember = (id: string): { success: boolean; error?: string } => {
    const target = staffList.find((u) => u.id === id);
    if (!target) return { success: false, error: 'Account not found.' };
    if (currentUser?.id === id) return { success: false, error: 'Cannot delete the signed-in account.' };
    if (!isSuperAdmin && (target.role !== 'staff' || target.branchId !== activeBranchId)) {
      return { success: false, error: 'Branch Admins can only remove staff from their own branch.' };
    }
    if (target.role === 'super_admin') {
      const otherOwners = staffList.filter((u) => u.id !== id && u.role === 'super_admin' && u.active !== false);
      if (otherOwners.length === 0) return { success: false, error: 'Cannot delete the last Super Admin.' };
    }
    const next = staffList.filter((u) => u.id !== id);
    setStaffList(next);
    saveToStorage('brk_staff_accounts', next);
    dbService.syncStaffAccounts(next);
    appendAuditLog({
      action: 'admin_account_changed',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: target.branchId,
      targetType: 'account',
      targetId: id,
      summary: `Deleted account ${target.name}`,
    });
    return { success: true };
  };

  const updatePins = async (newPins: {
    admin?: string;
    staff?: string;
  }): Promise<{ success: boolean; error?: string }> => {
    if (!isSuperAdmin) {
      return { success: false, error: 'Only the Super Admin can change master PINs.' };
    }
    if (newPins.admin && !/^\d{4,6}$/.test(newPins.admin.trim())) {
      return { success: false, error: 'Super Admin PIN must be 4–6 numeric digits.' };
    }
    if (newPins.staff && !/^\d{4,6}$/.test(newPins.staff.trim())) {
      return { success: false, error: 'Staff PIN must be 4–6 numeric digits.' };
    }
    if (newPins.admin && newPins.staff && newPins.admin.trim() === newPins.staff.trim()) {
      return { success: false, error: 'Super Admin PIN and Staff PIN cannot be identical.' };
    }
    if (newPins.admin) {
      const res = await updateStaffMember('usr-admin-01', { newPin: newPins.admin.trim() });
      if (!res.success) return res;
    }
    if (newPins.staff) {
      const res = await updateStaffMember('usr-staff-01', { newPin: newPins.staff.trim() });
      if (!res.success) return res;
    }
    return { success: true };
  };

  const resetPinsToDefault = async () => {
    if (!isSuperAdmin) return;
    const seeded = await buildSeedRoster();
    setStaffList(seeded);
    saveToStorage('brk_staff_accounts', seeded);
    dbService.syncStaffAccounts(seeded);
    appendAuditLog({
      action: 'pin_reset',
      actorId: currentUser?.id,
      actorName: currentUser?.name,
      actorRole: currentUser?.role,
      branchId: 'all',
      targetType: 'account',
      summary: 'Super Admin restored default hashed PINs across accounts',
    });
  };

  const logout = () => {
    if (currentUser) {
      appendAuditLog({
        action: 'auth_logout',
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        branchId: currentUser.branchId,
        targetType: 'auth',
        summary: `${currentUser.name} locked / signed out`,
      });
    }
    setCurrentUser(null);
    setSession(null);
    saveToStorage('brk_current_user', null);
    saveToStorage(SESSION_KEY, null);
    setAuthError(null);
  };

  const clearError = () => setAuthError(null);

  const activeBranch = getBranchById(activeBranchId);
  const accessibleBranches = isSuperAdmin ? BRANCHES : [activeBranch];

  const value = useMemo<AuthContextType>(
    () => ({
      currentUser,
      session,
      role: currentUser?.role ?? null,
      isAuthenticated: !!currentUser,
      isSuperAdmin,
      isAdmin: currentUser?.role === 'super_admin' || currentUser?.role === 'admin',
      isStaff: currentUser?.role === 'staff',
      assignedBranchId,
      activeBranchId,
      activeBranch,
      accessibleBranches,
      switchBranch,
      pins: DEFAULT_TERMINAL_PINS,
      staffList,
      addStaffMember,
      updateStaffMember,
      upsertBranchAdmin,
      resetUserPin,
      deleteStaffMember,
      verifyAdminPin,
      loginWithPin,
      loginWithCredentials,
      updatePins,
      resetPinsToDefault,
      logout,
      authError,
      clearError,
      lockoutSecondsRemaining,
      failedAttempts: lockout.failedAttempts,
    }),
    [currentUser, session, authError, staffList, activeBranchId, isSuperAdmin, lockoutSecondsRemaining, lockout.failedAttempts]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
