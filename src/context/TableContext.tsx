/* Apple UI Design System – Verified: 8pt Grid, SF Pro Typography, Material-Depth, Natural Spring Motion */

import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { Table, TableSession, TableStatus, TableBooking, TableType } from '../types/table.types';
import { INITIAL_SESSIONS, INITIAL_BOOKINGS, getInitialTablesForBranch } from '../data/initialTables';
import { isExactSecondsBranch } from '../config/branches';
import { loadFromStorage, saveToStorage, clearBookingsStorage } from '../utils/storage';
import { dbService, mergeRemoteWithPending, getAdaptivePollMs } from '../services/db';
import { getSupabaseClient } from '../services/supabaseClient';
import { useAuth } from './AuthContext';
import { generateEntityId } from '../utils/formatters';
import { normalizeTableArea, sortTablesSerially } from '../utils/tableArea';
import {
  computeBookingEndTime,
  findAvailableTableForSlot,
  generateUniqueBookingPin,
  hasBookingOverlap,
  isTableBusyForImmediateSlot,
} from '../utils/domainEngine';

interface StartSessionParams {
  tableId: string;
  primaryCustomerName: string;
  primaryCustomerPhone?: string;
  customerId?: string;
  playersCount: number;
  playerNames: string[];
  plannedDurationMinutes?: number;
  notes?: string;
}

export interface AddBookingParams {
  tableId?: string;
  tableName?: string;
  tableType?: TableType;
  autoAllocate?: boolean;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  bookingDate: string;
  startTime: string;
  durationMinutes: number;
  advanceDeposit: number;
  playersCount: number;
  source?: 'walk_in' | 'online' | 'phone';
  notes?: string;
}

export interface BookingActionResult {
  success: boolean;
  booking?: TableBooking;
  error?: string;
}

export interface SessionActionResult {
  success: boolean;
  session?: TableSession;
  error?: string;
}

interface TableContextType {
  tables: Table[];
  sessions: TableSession[];
  activeSessionsMap: Record<string, TableSession>; // tableId -> TableSession
  bookings: TableBooking[];
  startSession: (params: StartSessionParams) => SessionActionResult;
  verifyTableAvailability: (tableId: string) => Promise<{ available: boolean; error?: string }>;
  pauseSession: (tableId: string) => void;
  resumeSession: (tableId: string) => void;
  extendSession: (tableId: string, additionalMinutes: number) => boolean;
  transferSession: (fromTableId: string, toTableId: string, reason?: string) => boolean;
  endSession: (tableId: string) => TableSession | null;
  softDeleteSession: (sessionId: string, reason: string, adminPin: string, staffName: string) => Promise<{ success: boolean; error?: string }>;
  linkCafeOrderToTable: (tableId: string, orderId: string) => void;
  setTableStatus: (tableId: string, status: TableStatus) => void;
  // Admin Table Studio Capabilities
  addTable: (tableData: Omit<Table, 'id' | 'status'>) => void;
  updateTable: (tableId: string, updates: Partial<Table>) => void;
  deleteTable: (tableId: string) => { success: boolean; message?: string };
  // Booking & Reservation Ledger
  addBooking: (bookingData: AddBookingParams) => BookingActionResult;
  updateBooking: (
    bookingId: string,
    updates: Partial<Pick<TableBooking, 'tableId' | 'bookingDate' | 'startTime' | 'durationMinutes' | 'playersCount' | 'advanceDeposit' | 'notes' | 'status'>>
  ) => BookingActionResult;
  verifyBookingByPin: (pin: string) => BookingActionResult;
  cancelBooking: (bookingId: string) => void;
  checkInBooking: (bookingId: string) => boolean;
  clearAllBookings: () => void;
  isNewBookingModalOpen: boolean;
  openNewBookingModal: () => void;
  closeNewBookingModal: () => void;
  isWalkInModalOpen: boolean;
  walkInPreselectTableId: string | null;
  openWalkInModal: (tableId?: string | null) => void;
  closeWalkInModal: () => void;
  tickCounter: number; // Incrementing counter every second to drive live timers
  isLoading: boolean;
  isSyncing: boolean;
}

const TableContext = createContext<TableContextType | undefined>(undefined);

export const TableProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAdmin, verifyAdminPin, activeBranchId } = useAuth();
  const [tables, setTables] = useState<Table[]>(() => {
    const defaults = getInitialTablesForBranch(activeBranchId);
    const loaded = loadFromStorage<Table[]>('tables', defaults).map(normalizeTableArea);
    // Safe Katraj-only rate upgrade from legacy seed (150/180/250 -> 200/300, minMinutes 0).
    // Never modifies existing sessions or historical bills; Gangadham & Camp untouched.
    if (activeBranchId === 'katraj') {
      const upgraded = loaded.map((tbl) => {
        if (tbl.type === 'pool' && (tbl.ratePerHour === 150 || tbl.ratePerHour === 180)) {
          return { ...tbl, ratePerHour: 200, ratePerMinute: Number((200 / 60).toFixed(2)), minMinutes: 0 };
        }
        if (tbl.type === 'snooker' && tbl.ratePerHour === 250) {
          return { ...tbl, ratePerHour: 300, ratePerMinute: 5.0, minMinutes: 0 };
        }
        return tbl;
      });
      return sortTablesSerially(upgraded);
    }
    return sortTablesSerially(loaded);
  });

  const [sessions, setSessions] = useState<TableSession[]>(() =>
    loadFromStorage('sessions', INITIAL_SESSIONS)
  );

  // Synchronous refs & in-flight lock to prevent double submissions / concurrent table booking races
  const tablesRef = useRef<Table[]>(tables);
  tablesRef.current = tables;
  const sessionsRef = useRef<TableSession[]>(sessions);
  sessionsRef.current = sessions;
  const inFlightStartsRef = useRef<Set<string>>(new Set());

  const [bookings, setBookings] = useState<TableBooking[]>(() => {
    const stored = loadFromStorage<TableBooking[]>('bookings', []);
    if (stored && stored.length > 0) return stored;
    return INITIAL_BOOKINGS;
  });

  // Global new reservation modal state (accessible via footer CTA anywhere)
  const [isNewBookingModalOpen, setIsNewBookingModalOpen] = useState(false);
  const openNewBookingModal = () => setIsNewBookingModalOpen(true);
  const closeNewBookingModal = () => setIsNewBookingModalOpen(false);

  // Global manual walk-in booking modal state (direct session start, no advance booking)
  const [isWalkInModalOpen, setIsWalkInModalOpen] = useState(false);
  const [walkInPreselectTableId, setWalkInPreselectTableId] = useState<string | null>(null);
  const openWalkInModal = (tableId?: string | null) => {
    setWalkInPreselectTableId(tableId ?? null);
    setIsWalkInModalOpen(true);
  };
  const closeWalkInModal = () => {
    setIsWalkInModalOpen(false);
    setWalkInPreselectTableId(null);
  };

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  // Heartbeat ticker for synchronized timer updates
  const [tickCounter, setTickCounter] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setTickCounter((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Real-time synchronization between Staff and Admin terminals (authenticated sessions only)
  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      setIsSyncing(false);
      return;
    }

    // Initialize realtime WebSocket listener
    const unsubRealtime = dbService.initRealtimeSubscription();

    const syncFromCloud = () => {
      setIsSyncing(true);
      Promise.all([
        dbService.fetchTables().then((remoteTables) => {
          if (remoteTables && remoteTables.length > 0) {
            const pending = dbService.getPendingEntityIds('table');
            setTables((prev) =>
              sortTablesSerially(mergeRemoteWithPending(remoteTables, prev, pending).map(normalizeTableArea))
            );
          }
        }),
        dbService.fetchSessions().then((remoteSessions) => {
          if (remoteSessions) {
            const pending = dbService.getPendingEntityIds('session');
            setSessions((prev) => mergeRemoteWithPending(remoteSessions, prev, pending));
          }
        }),
        dbService.fetchBookings().then((remoteBookings) => {
          if (remoteBookings !== null) {
            const pending = dbService.getPendingEntityIds('booking');
            setBookings((prev) => {
              const merged = mergeRemoteWithPending(remoteBookings, prev, pending);
              saveToStorage('bookings', merged);
              return merged;
            });
          }
        }),
      ]).finally(() => {
        setIsLoading(false);
        setIsSyncing(false);
      });
    };

    // Initial fetch on mount
    syncFromCloud();

    // Adaptive cloud sync: only poll when a live Supabase backend is configured
    // (local browser mode still receives instant updates via BroadcastChannel & local state).
    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const hasCloud = Boolean(getSupabaseClient());
    const scheduleNext = () => {
      if (!hasCloud) return;
      pollTimer = setTimeout(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          syncFromCloud();
        }
        scheduleNext();
      }, getAdaptivePollMs());
    };
    scheduleNext();

    const handleVisibility = () => {
      if (hasCloud && document.visibilityState === 'visible') syncFromCloud();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    // Listen to live table changes
    const unsubTable = dbService.onTableChange((tbl, action) => {
      if (action === 'DELETE') {
        setTables((prev) => prev.filter((t) => t.id !== tbl.id));
      } else {
        setTables((prev) => {
          const idx = prev.findIndex((t) => t.id === tbl.id);
          if (idx > -1) {
            const next = [...prev];
            next[idx] = { ...next[idx], ...tbl };
            return next;
          }
          return [...prev, tbl];
        });
      }
    });

    // Listen to live session changes (starts, pauses, resumes, settlements)
    const unsubSession = dbService.onSessionChange((sess, action) => {
      if (action === 'DELETE') {
        setSessions((prev) => prev.filter((s) => s.id !== sess.id));
      } else {
        setSessions((prev) => {
          const idx = prev.findIndex((s) => s.id === sess.id);
          if (idx > -1) {
            const next = [...prev];
            next[idx] = sess;
            return next;
          }
          return [sess, ...prev];
        });
      }
    });

    // Listen to live booking changes
    const unsubBooking = dbService.onBookingChange((bkg, action) => {
      if (action === 'DELETE') {
        setBookings((prev) => prev.filter((b) => b.id !== bkg.id));
      } else {
        setBookings((prev) => {
          const idx = prev.findIndex((b) => b.id === bkg.id);
          if (idx > -1) {
            const next = [...prev];
            next[idx] = bkg;
            return next;
          }
          return [bkg, ...prev];
        });
      }
    });

    return () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibility);
      unsubRealtime();
      unsubTable();
      unsubSession();
      unsubBooking();
    };
  }, [currentUser?.id]);

  // Sync to local storage
  useEffect(() => {
    saveToStorage('tables', tables);
  }, [tables]);

  useEffect(() => {
    saveToStorage('sessions', sessions);
  }, [sessions]);

  useEffect(() => {
    saveToStorage('bookings', bookings);
  }, [bookings]);

  // Fast hashmap of active table sessions with guaranteed fallback for occupied/paused tables
  const activeSessionsMap = useMemo(() => {
    const map: Record<string, TableSession> = {};
    for (const sess of sessions) {
      if (sess.status !== 'completed' && !sess.isDeleted && !map[sess.tableId]) {
        map[sess.tableId] = sess;
      }
    }

    // Guarantee that if a table is occupied or paused in cloud, an active session entry always exists
    for (const table of tables) {
      if ((table.status === 'occupied' || table.status === 'paused') && !map[table.id]) {
        const latestSession = sessions.find((s) => s.tableId === table.id && s.status !== 'completed' && !s.isDeleted);
        if (latestSession) {
          map[table.id] = latestSession;
        } else {
          map[table.id] = {
            id: table.currentSessionId || `sess_${table.id}_live`,
            tableId: table.id,
            tableName: table.name,
            tableType: table.type,
            ratePerHour: table.ratePerHour,
            ratePerMinute: table.ratePerMinute ?? Number((table.ratePerHour / 60).toFixed(2)),
            startTime: new Date().toISOString(),
            totalPausedDurationMs: 0,
            primaryCustomerName: 'Live Game (Staff In-Progress)',
            playersCount: 1,
            playerNames: ['Player 1'],
            status: table.status === 'paused' ? 'paused' : 'active',
            linkedCafeOrderIds: [],
          };
        }
      }
    }
    return map;
  }, [sessions, tables]);

  const verifyTableAvailability = async (tableId: string): Promise<{ available: boolean; error?: string }> => {
    if (inFlightStartsRef.current.has(tableId)) {
      return {
        available: false,
        error: 'A session is already being started on this table. Please wait.',
      };
    }

    const localTable = tablesRef.current.find((t) => t.id === tableId);
    if (!localTable) {
      return { available: false, error: 'Selected table was not found.' };
    }

    const localActive = sessionsRef.current.find(
      (s) => s.tableId === tableId && s.status !== 'completed' && !s.isDeleted
    );
    if (localTable.status !== 'available' || localActive) {
      const who = localActive?.primaryCustomerName;
      return {
        available: false,
        error: who
          ? `${localTable.name} was already booked for ${who} (${localTable.status}). Please choose another available table.`
          : `${localTable.name} is no longer available (${localTable.status}). Please choose another available table.`,
      };
    }

    const remoteCheck = await dbService.checkTableAvailabilityRemote(tableId);
    if (!remoteCheck.available) {
      // Refresh local state from backend so the dashboard reflects the latest occupancy immediately
      Promise.all([
        dbService.fetchTables().then((remoteTables) => {
          if (remoteTables && remoteTables.length > 0) {
            const pending = dbService.getPendingEntityIds('table');
            setTables((prev) =>
              sortTablesSerially(mergeRemoteWithPending(remoteTables, prev, pending).map(normalizeTableArea))
            );
          }
        }),
        dbService.fetchSessions().then((remoteSessions) => {
          if (remoteSessions) {
            const pending = dbService.getPendingEntityIds('session');
            setSessions((prev) => mergeRemoteWithPending(remoteSessions, prev, pending));
          }
        }),
      ]).catch(() => {
        // Non-blocking refresh; error message already returned to caller
      });

      return {
        available: false,
        error:
          remoteCheck.error ||
          `${localTable.name} was already booked by another staff member. Please select another available table.`,
      };
    }

    return { available: true };
  };

  const startSession = (params: StartSessionParams): SessionActionResult => {
    if (inFlightStartsRef.current.has(params.tableId)) {
      return {
        success: false,
        error: 'A session is already being started on this table. Please wait.',
      };
    }

    const targetTable = tablesRef.current.find((t) => t.id === params.tableId);
    if (!targetTable) {
      return { success: false, error: 'Selected table was not found.' };
    }

    const existingActive = sessionsRef.current.find(
      (s) => s.tableId === targetTable.id && s.status !== 'completed' && !s.isDeleted
    );
    if (targetTable.status !== 'available' || existingActive) {
      return {
        success: false,
        error: `${targetTable.name} is no longer available (${targetTable.status}). Please choose another table.`,
      };
    }

    inFlightStartsRef.current.add(targetTable.id);

    const startTimeIso = new Date().toISOString();
    const plannedDurationMinutes =
      params.plannedDurationMinutes && params.plannedDurationMinutes > 0
        ? Math.round(params.plannedDurationMinutes)
        : undefined;
    const expectedEndTime = plannedDurationMinutes
      ? new Date(Date.now() + plannedDurationMinutes * 60_000).toISOString()
      : undefined;

    const newSessionId = generateEntityId('sess');
    const exactSecondsMode = isExactSecondsBranch(activeBranchId);
    const newSession: TableSession = {
      id: newSessionId,
      tableId: targetTable.id,
      tableName: targetTable.name,
      tableType: targetTable.type,
      ratePerHour: targetTable.ratePerHour,
      ratePerMinute: targetTable.ratePerMinute ?? Number((targetTable.ratePerHour / 60).toFixed(2)),
      billingMode: exactSecondsMode ? 'exact_seconds' : 'per_minute',
      gracePeriodSeconds: 0,
      startTime: startTimeIso,
      totalPausedDurationMs: 0,
      plannedDurationMinutes,
      expectedEndTime,
      primaryCustomerName: params.primaryCustomerName.trim() || 'Walk-in Guest',
      primaryCustomerPhone: params.primaryCustomerPhone,
      customerId: params.customerId,
      playersCount: params.playersCount || 2,
      playerNames: params.playerNames.length > 0 ? params.playerNames : [params.primaryCustomerName.trim() || 'Player 1'],
      status: 'active',
      notes: params.notes,
      linkedCafeOrderIds: [],
    };

    const updatedTable: Table = {
      ...targetTable,
      status: 'occupied',
      currentSessionId: newSessionId,
    };

    // Update synchronous refs immediately to block same-tick double clicks
    sessionsRef.current = [newSession, ...sessionsRef.current];
    tablesRef.current = tablesRef.current.map((t) => (t.id === targetTable.id ? updatedTable : t));

    setSessions((prev) => [newSession, ...prev]);
    setTables((prev) =>
      prev.map((t) => (t.id === targetTable.id ? updatedTable : t))
    );

    // Sync via existing Supabase / Realtime service layer
    dbService.syncSession(newSession);
    dbService.syncTable(updatedTable);

    setTimeout(() => {
      inFlightStartsRef.current.delete(targetTable.id);
    }, 1000);

    return { success: true, session: newSession };
  };

  const pauseSession = (tableId: string) => {
    const active = activeSessionsMap[tableId];
    if (!active || active.status !== 'active') return;

    const pausedAt = new Date().toISOString();
    const updatedSession: TableSession = { ...active, status: 'paused', pausedAt };
    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? updatedSession : s))
    );
    const targetTable = tables.find((t) => t.id === tableId);
    const updatedTable: Table | undefined = targetTable
      ? { ...targetTable, status: 'paused', currentSessionId: active.id }
      : undefined;
    if (updatedTable) {
      setTables((prev) =>
        prev.map((t) => (t.id === tableId ? updatedTable : t))
      );
      dbService.syncTable(updatedTable);
    }
    dbService.syncSession(updatedSession);
  };

  const resumeSession = (tableId: string) => {
    const active = activeSessionsMap[tableId];
    if (!active || active.status !== 'paused' || !active.pausedAt) return;

    const pauseEnd = Date.now();
    const pauseStart = new Date(active.pausedAt).getTime();
    const additionalPausedMs = Math.max(0, pauseEnd - pauseStart);

    const updatedSession: TableSession = {
      ...active,
      status: 'active',
      pausedAt: undefined,
      totalPausedDurationMs: (active.totalPausedDurationMs || 0) + additionalPausedMs,
    };

    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? updatedSession : s))
    );
    const targetTable = tables.find((t) => t.id === tableId);
    const updatedTable: Table | undefined = targetTable
      ? { ...targetTable, status: 'occupied', currentSessionId: active.id }
      : undefined;
    if (updatedTable) {
      setTables((prev) =>
        prev.map((t) => (t.id === tableId ? updatedTable : t))
      );
      dbService.syncTable(updatedTable);
    }
    dbService.syncSession(updatedSession);
  };

  const extendSession = (tableId: string, additionalMinutes: number): boolean => {
    const active = activeSessionsMap[tableId];
    if (!active || additionalMinutes <= 0) return false;

    const addMins = Math.round(additionalMinutes);
    const currentPlanned = active.plannedDurationMinutes && active.plannedDurationMinutes > 0
      ? active.plannedDurationMinutes
      : 60;
    const nextPlanned = currentPlanned + addMins;

    const baseEndMs = active.expectedEndTime
      ? Math.max(Date.now(), new Date(active.expectedEndTime).getTime())
      : new Date(active.startTime).getTime() + currentPlanned * 60_000 + (active.totalPausedDurationMs || 0);
    const nextExpectedEndIso = new Date(baseEndMs + addMins * 60_000).toISOString();

    const updatedSession: TableSession = {
      ...active,
      plannedDurationMinutes: nextPlanned,
      expectedEndTime: nextExpectedEndIso,
    };

    setSessions((prev) => prev.map((s) => (s.id === active.id ? updatedSession : s)));
    dbService.syncSession(updatedSession);
    return true;
  };

  const transferSession = (fromTableId: string, toTableId: string, reason?: string): boolean => {
    const sourceTable = tables.find((t) => t.id === fromTableId);
    const destTable = tables.find((t) => t.id === toTableId);
    const active = activeSessionsMap[fromTableId];

    if (!sourceTable || !destTable || !active || destTable.status !== 'available') {
      return false;
    }

    const updatedSession: TableSession = {
      ...active,
      tableId: destTable.id,
      tableName: destTable.name,
      tableType: destTable.type,
      ratePerHour: destTable.ratePerHour,
      ratePerMinute: destTable.ratePerMinute ?? Number((destTable.ratePerHour / 60).toFixed(2)),
      notes: active.notes
        ? `${active.notes} | Transferred from ${sourceTable.name}: ${reason || 'Customer request'}`
        : `Transferred from ${sourceTable.name}: ${reason || 'Customer request'}`,
    };

    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? updatedSession : s))
    );

    const updatedSource = { ...sourceTable, status: 'available' as TableStatus, currentSessionId: undefined };
    const updatedDest = {
      ...destTable,
      status: (active.status === 'paused' ? 'paused' : 'occupied') as TableStatus,
      currentSessionId: active.id,
    };

    setTables((prev) =>
      prev.map((t) => {
        if (t.id === fromTableId) return updatedSource;
        if (t.id === toTableId) return updatedDest;
        return t;
      })
    );

    dbService.syncSession(updatedSession);
    dbService.syncTable(updatedSource);
    dbService.syncTable(updatedDest);

    return true;
  };

  const endSession = (tableId: string): TableSession | null => {
    const active = activeSessionsMap[tableId];
    if (!active) return null;

    const endMs = Date.now();
    const endTime = new Date(endMs).toISOString();
    // Fold any active pause duration (e.g. checkout preview pause) so completed usage never overcounts paused time
    let totalPausedDurationMs = active.totalPausedDurationMs || 0;
    if (active.status === 'paused' && active.pausedAt) {
      const pauseGapMs = endMs - new Date(active.pausedAt).getTime();
      if (pauseGapMs > 0) {
        totalPausedDurationMs += pauseGapMs;
      }
    }
    const finalSession: TableSession = {
      ...active,
      endTime,
      pausedAt: undefined,
      totalPausedDurationMs,
      status: 'completed',
    };

    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? finalSession : s))
    );

    setTables((prev) =>
      prev.map((t) =>
        t.id === tableId
          ? { ...t, status: 'available', currentSessionId: undefined }
          : t
      )
    );

    dbService.syncSession(finalSession);
    const tbl = tables.find((t) => t.id === tableId);
    if (tbl) {
      dbService.syncTable({ ...tbl, status: 'available', currentSessionId: undefined });
    }

    return finalSession;
  };

  const softDeleteSession = async (
    sessionId: string,
    reason: string,
    adminPin: string,
    staffName: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!isAdmin && !(await verifyAdminPin(adminPin))) {
      return { success: false, error: 'Valid Admin PIN is required to cancel a session.' };
    }
    const target = sessionsRef.current.find((s) => s.id === sessionId);
    if (!target) return { success: false, error: 'Session not found' };

    const updated: TableSession = {
      ...target,
      isDeleted: true,
      deletedAt: new Date().toISOString(),
      deletedBy: staffName,
      deleteReason: reason,
    };

    setSessions((prev) => {
      const next = prev.map((s) => (s.id === sessionId ? updated : s));
      saveToStorage('sessions', next);
      return next;
    });

    // Free table ONLY if this cancelled session is the table's current active session
    const table = tablesRef.current.find((t) => t.id === target.tableId);
    if (
      table &&
      target.status !== 'completed' &&
      (table.currentSessionId === sessionId || (!table.currentSessionId && (table.status === 'occupied' || table.status === 'paused')))
    ) {
      const updatedTable: Table = {
        ...table,
        status: 'available',
        currentSessionId: undefined,
      };
      setTables((prev) => prev.map((t) => (t.id === table.id ? updatedTable : t)));
      dbService.syncTable(updatedTable);
    }

    await dbService.syncSession(updated);
    return { success: true };
  };

  const linkCafeOrderToTable = (tableId: string, orderId: string) => {
    const active = activeSessionsMap[tableId];
    if (!active) return;

    const updatedSession: TableSession = {
      ...active,
      linkedCafeOrderIds: active.linkedCafeOrderIds?.includes(orderId)
        ? active.linkedCafeOrderIds
        : [...(active.linkedCafeOrderIds || []), orderId],
    };

    setSessions((prev) =>
      prev.map((s) => (s.id === active.id ? updatedSession : s))
    );

    dbService.syncSession(updatedSession);
  };

  const setTableStatus = (tableId: string, status: TableStatus) => {
    setTables((prev) =>
      prev.map((t) => {
        if (t.id === tableId) {
          const updated = { ...t, status };
          dbService.syncTable(updated);
          return updated;
        }
        return t;
      })
    );
  };

  // --- ADMIN TABLE STUDIO FUNCTIONS ---
  const addTable = (tableData: Omit<Table, 'id' | 'status'>) => {
    const newId = generateEntityId('tbl');
    const newTable: Table = normalizeTableArea({
      ...tableData,
      id: newId,
      status: 'available',
    });
    setTables((prev) => sortTablesSerially([...prev, newTable]));
    dbService.syncTable(newTable);
  };

  const updateTable = (tableId: string, updates: Partial<Table>) => {
    setTables((prev) =>
      sortTablesSerially(
        prev.map((t) => {
          if (t.id === tableId) {
            const updated = normalizeTableArea({ ...t, ...updates });
            dbService.syncTable(updated);
            return updated;
          }
          return t;
        })
      )
    );
  };

  const deleteTable = (tableId: string): { success: boolean; message?: string } => {
    const targetTable = tables.find((t) => t.id === tableId);
    if (!targetTable) {
      return { success: false, message: 'Table not found.' };
    }
    if (targetTable.status === 'occupied' || targetTable.status === 'paused') {
      return {
        success: false,
        message: `Cannot delete ${targetTable.name} while a live session is in progress. Please settle and close the table first.`,
      };
    }
    setTables((prev) => prev.filter((t) => t.id !== tableId));
    dbService.deleteTableRemote(tableId);
    return { success: true };
  };

  // --- BOOKING & RESERVATION FUNCTIONS ---
  const addBooking = (bookingData: AddBookingParams): BookingActionResult => {
    const duration = Math.max(15, Number(bookingData.durationMinutes) || 60);
    let resolvedTable: Table | undefined;

    if (bookingData.autoAllocate || !bookingData.tableId) {
      const requestedType: TableType = bookingData.tableType || 'pool';
      const allocated = findAvailableTableForSlot(
        tables,
        bookings,
        requestedType,
        bookingData.bookingDate,
        bookingData.startTime,
        duration
      );
      if (!allocated) {
        return {
          success: false,
          error: `No ${requestedType} tables are free on ${bookingData.bookingDate} at ${bookingData.startTime}.`,
        };
      }
      resolvedTable = allocated;
    } else {
      resolvedTable = tables.find((t) => t.id === bookingData.tableId);
      if (!resolvedTable) {
        return { success: false, error: 'Selected table not found.' };
      }
      if (isTableBusyForImmediateSlot(resolvedTable, bookingData.bookingDate, bookingData.startTime, duration)) {
        return {
          success: false,
          error: `${resolvedTable.name} is currently ${resolvedTable.status} for that time slot.`,
        };
      }
      const conflict = hasBookingOverlap(
        bookings,
        resolvedTable.id,
        bookingData.bookingDate,
        bookingData.startTime,
        duration
      );
      if (conflict) {
        return {
          success: false,
          error: `${resolvedTable.name} is already booked (${conflict.startTime} for ${conflict.durationMinutes}m) by ${conflict.customerName}.`,
        };
      }
    }

    const source = bookingData.source || 'walk_in';
    const bookingPin = generateUniqueBookingPin(bookings);
    const endTime = computeBookingEndTime(bookingData.startTime, duration);
    const initialStatus: TableBooking['status'] =
      source === 'online' ? 'pending_verification' : 'confirmed';

    const newBooking: TableBooking = {
      id: generateEntityId('bkg'),
      bookingPin,
      tableId: resolvedTable.id,
      tableName: resolvedTable.name,
      tableType: resolvedTable.type,
      customerId: bookingData.customerId,
      customerName: bookingData.customerName,
      customerPhone: bookingData.customerPhone,
      bookingDate: bookingData.bookingDate,
      startTime: bookingData.startTime,
      endTime,
      durationMinutes: duration,
      advanceDeposit: Number(bookingData.advanceDeposit) || 0,
      playersCount: Number(bookingData.playersCount) || 2,
      source,
      status: initialStatus,
      notes: bookingData.notes,
      createdAt: new Date().toISOString(),
    };

    setBookings((prev) => [newBooking, ...prev]);
    dbService.syncBooking(newBooking);
    return { success: true, booking: newBooking };
  };

  const updateBooking = (
    bookingId: string,
    updates: Partial<Pick<TableBooking, 'tableId' | 'bookingDate' | 'startTime' | 'durationMinutes' | 'playersCount' | 'advanceDeposit' | 'notes' | 'status'>>
  ): BookingActionResult => {
    const existing = bookings.find((b) => b.id === bookingId);
    if (!existing) return { success: false, error: 'Booking not found.' };

    const nextTableId = updates.tableId ?? existing.tableId;
    const nextDate = updates.bookingDate ?? existing.bookingDate;
    const nextStart = updates.startTime ?? existing.startTime;
    const nextDuration = Math.max(15, updates.durationMinutes ?? existing.durationMinutes);
    const targetTable = tables.find((t) => t.id === nextTableId);
    if (!targetTable) return { success: false, error: 'Target table not found.' };

    if ((updates.status ?? existing.status) !== 'cancelled') {
      const conflict = hasBookingOverlap(
        bookings,
        nextTableId,
        nextDate,
        nextStart,
        nextDuration,
        bookingId
      );
      if (conflict) {
        return {
          success: false,
          error: `${targetTable.name} overlaps with ${conflict.customerName}'s booking (${conflict.startTime}).`,
        };
      }
    }

    const updated: TableBooking = {
      ...existing,
      ...updates,
      tableId: targetTable.id,
      tableName: targetTable.name,
      tableType: targetTable.type,
      bookingDate: nextDate,
      startTime: nextStart,
      durationMinutes: nextDuration,
      endTime: computeBookingEndTime(nextStart, nextDuration),
    };

    setBookings((prev) => prev.map((b) => (b.id === bookingId ? updated : b)));
    dbService.syncBooking(updated);
    return { success: true, booking: updated };
  };

  const verifyBookingByPin = (pin: string): BookingActionResult => {
    const cleanPin = pin.trim().toUpperCase();
    if (!cleanPin) {
      return { success: false, error: 'Please enter a valid Booking PIN.' };
    }
    const matched = bookings.find(
      (b) =>
        b.status !== 'cancelled' &&
        (b.bookingPin?.toUpperCase() === cleanPin || b.id.slice(-6).toUpperCase() === cleanPin)
    );
    if (!matched) {
      return { success: false, error: `No active booking found for PIN "${cleanPin}".` };
    }
    if (matched.status === 'checked-in') {
      return { success: false, error: `Booking PIN ${cleanPin} (${matched.customerName}) is already checked in.` };
    }

    if (matched.status === 'pending_verification') {
      const confirmed: TableBooking = { ...matched, status: 'confirmed' };
      setBookings((prev) => prev.map((b) => (b.id === matched.id ? confirmed : b)));
      dbService.syncBooking(confirmed);
      return { success: true, booking: confirmed };
    }
    return { success: true, booking: matched };
  };

  const cancelBooking = (bookingId: string) => {
    setBookings((prev) =>
      prev.map((b) => {
        if (b.id === bookingId) {
          const updated = { ...b, status: 'cancelled' as const };
          dbService.syncBooking(updated);
          return updated;
        }
        return b;
      })
    );
  };

  const checkInBooking = (bookingId: string): boolean => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking || booking.status === 'cancelled' || booking.status === 'checked-in') return false;

    const targetTable = tables.find((t) => t.id === booking.tableId);
    if (!targetTable || targetTable.status !== 'available') {
      return false;
    }

    // Start session on this table with expected completion duration
    startSession({
      tableId: targetTable.id,
      primaryCustomerName: booking.customerName,
      primaryCustomerPhone: booking.customerPhone,
      customerId: booking.customerId,
      playersCount: booking.playersCount,
      playerNames: [booking.customerName],
      plannedDurationMinutes: booking.durationMinutes,
      notes: `Checked in via Booking PIN #${booking.bookingPin || booking.id.slice(-6)} (Deposit: ₹${booking.advanceDeposit}). ${booking.notes || ''}`.trim(),
    });

    // Mark booking checked-in
    setBookings((prev) =>
      prev.map((b) => {
        if (b.id === bookingId) {
          const updated = { ...b, status: 'checked-in' as const };
          dbService.syncBooking(updated);
          return updated;
        }
        return b;
      })
    );

    return true;
  };

  const clearAllBookings = () => {
    setBookings([]);
    clearBookingsStorage();
    dbService.clearAllBookingsRemote();
  };

  return (
    <TableContext.Provider
      value={{
        tables,
        sessions,
        activeSessionsMap,
        bookings,
        startSession,
        verifyTableAvailability,
        pauseSession,
        resumeSession,
        extendSession,
        transferSession,
        endSession,
        softDeleteSession,
        linkCafeOrderToTable,
        setTableStatus,
        addTable,
        updateTable,
        deleteTable,
        addBooking,
        updateBooking,
        verifyBookingByPin,
        cancelBooking,
        checkInBooking,
        clearAllBookings,
        isNewBookingModalOpen,
        openNewBookingModal,
        closeNewBookingModal,
        isWalkInModalOpen,
        walkInPreselectTableId,
        openWalkInModal,
        closeWalkInModal,
        tickCounter,
        isLoading,
        isSyncing,
      }}
    >
      {children}
    </TableContext.Provider>
  );
};

export const useTables = (): TableContextType => {
  const context = useContext(TableContext);
  if (!context) {
    throw new Error('useTables must be used within a TableProvider');
  }
  return context;
};
