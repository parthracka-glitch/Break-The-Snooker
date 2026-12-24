import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Customer, WalletTransaction, MembershipTier } from '../types/customer.types';
import { INITIAL_CUSTOMERS } from '../data/initialCustomers';
import { loadFromStorage, saveToStorage, clearCustomersStorage } from '../utils/storage';
import { dbService, mergeRemoteWithPending, getAdaptivePollMs } from '../services/db';
import { getSupabaseClient } from '../services/supabaseClient';
import { useAuth } from './AuthContext';
import { getLocalDateString, generateEntityId } from '../utils/formatters';

interface AddCustomerInput {
  name: string;
  phone: string;
  email?: string;
  tier?: MembershipTier;
  preferredGame?: 'pool' | 'snooker' | 'both';
  notes?: string;
}

interface CustomerContextType {
  customers: Customer[];
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  filteredCustomers: Customer[];
  getCustomerById: (id: string) => Customer | undefined;
  findCustomerByPhone: (phone: string) => Customer | undefined;
  addCustomer: (input: AddCustomerInput) => Customer;
  updateCustomer: (id: string, updates: Partial<Customer>) => void;
  topUpWallet: (customerId: string, amount: number, notes?: string) => void;
  deductWallet: (customerId: string, amount: number, billId: string) => boolean;
  clearAllCustomers: () => void;
  deleteCustomer: (id: string) => Promise<void>;
  walletTransactions: WalletTransaction[];
  isLoading: boolean;
  isSyncing: boolean;
}

const CustomerContext = createContext<CustomerContextType | undefined>(undefined);

export const CustomerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAdmin } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>(() =>
    loadFromStorage('customers', INITIAL_CUSTOMERS)
  );
  const customersRef = useRef<Customer[]>(customers);
  customersRef.current = customers;

  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>(() =>
    loadFromStorage('wallet_txns', [])
  );

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      setIsSyncing(false);
      return;
    }
    const syncCustomersFromCloud = () => {
      setIsSyncing(true);
      dbService
        .fetchCustomers()
        .then((remoteCustomers) => {
          if (remoteCustomers) {
            const pending = dbService.getPendingEntityIds('customer');
            setCustomers((prev) => {
              const merged = mergeRemoteWithPending(remoteCustomers, prev, pending);
              saveToStorage('customers', merged);
              return merged;
            });
          }
        })
        .finally(() => {
          setIsLoading(false);
          setIsSyncing(false);
        });
    };

    // Initial fetch from cloud on mount
    syncCustomersFromCloud();

    let pollTimer: ReturnType<typeof setTimeout> | null = null;
    const hasCloud = Boolean(getSupabaseClient());
    const scheduleNext = () => {
      if (!hasCloud) return;
      pollTimer = setTimeout(() => {
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          syncCustomersFromCloud();
        }
        scheduleNext();
      }, getAdaptivePollMs());
    };
    scheduleNext();

    const handleVisibility = () => {
      if (hasCloud && document.visibilityState === 'visible') syncCustomersFromCloud();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    // Listen to live customer changes
    const unsubCustomer = dbService.onCustomerChange((cust, action) => {
      if (action === 'DELETE') {
        setCustomers((prev) => {
          const next = prev.filter((c) => c.id !== cust.id);
          saveToStorage('customers', next);
          return next;
        });
      } else {
        setCustomers((prev) => {
          const idx = prev.findIndex((c) => c.id === cust.id);
          let next: Customer[];
          if (idx > -1) {
            next = [...prev];
            next[idx] = { ...next[idx], ...cust };
          } else {
            next = [cust, ...prev];
          }
          saveToStorage('customers', next);
          return next;
        });
      }
    });

    return () => {
      if (pollTimer) clearTimeout(pollTimer);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', handleVisibility);
      unsubCustomer();
    };
  }, [currentUser?.id]);

  useEffect(() => {
    saveToStorage('customers', customers);
  }, [customers]);

  useEffect(() => {
    saveToStorage('wallet_txns', walletTransactions);
  }, [walletTransactions]);

  const filteredCustomers = customers.filter((c) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      (c.email && c.email.toLowerCase().includes(q))
    );
  });

  const getCustomerById = (id: string) => customers.find((c) => c.id === id);

  const findCustomerByPhone = (phone: string) => {
    const clean = phone.replace(/[\s-]/g, '');
    return customers.find((c) => c.phone.replace(/[\s-]/g, '').includes(clean));
  };

  const addCustomer = (input: AddCustomerInput): Customer => {
    const newCustomer: Customer = {
      id: generateEntityId('cust'),
      name: input.name,
      phone: input.phone,
      email: input.email,
      tier: input.tier || 'standard',
      walletBalance: 0,
      totalVisits: 1,
      totalSpent: 0,
      preferredGame: input.preferredGame || 'both',
      memberSince: getLocalDateString(),
      lastVisit: getLocalDateString(),
      notes: input.notes,
    };

    setCustomers((prev) => [newCustomer, ...prev]);
    dbService.syncCustomer(newCustomer);
    return newCustomer;
  };

  const updateCustomer = (id: string, updates: Partial<Customer>) => {
    customersRef.current = customersRef.current.map((c) => (c.id === id ? { ...c, ...updates } : c));
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const updated = { ...c, ...updates };
          dbService.syncCustomer(updated);
          return updated;
        }
        return c;
      })
    );
  };

  const topUpWallet = (customerId: string, amount: number, notes?: string) => {
    if (amount <= 0) return;
    const target = customersRef.current.find((c) => c.id === customerId);
    if (!target) return;
    const newBal = target.walletBalance + amount;
    customersRef.current = customersRef.current.map((c) =>
      c.id === customerId ? { ...c, walletBalance: newBal } : c
    );

    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id === customerId) {
          const nextBal = c.walletBalance + amount;
          const txn: WalletTransaction = {
            id: generateEntityId('wtx'),
            customerId,
            type: 'credit',
            amount,
            description: notes || 'Prepaid Wallet Recharge',
            timestamp: new Date().toISOString(),
            balanceAfter: nextBal,
          };
          setWalletTransactions((txns) => [txn, ...txns]);
          const updated = { ...c, walletBalance: nextBal };
          dbService.syncCustomer(updated);
          return updated;
        }
        return c;
      })
    );
  };

  const deductWallet = (customerId: string, amount: number, billId: string): boolean => {
    if (amount < 0 || !Number.isFinite(amount)) return false;
    const customer = customersRef.current.find((c) => c.id === customerId);
    if (!customer || customer.walletBalance < amount) {
      return false;
    }

    const updatedBalance = customer.walletBalance - amount;
    customersRef.current = customersRef.current.map((c) =>
      c.id === customerId ? { ...c, walletBalance: updatedBalance } : c
    );

    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id === customerId) {
          const nextBal = Math.max(0, c.walletBalance - amount);
          const txn: WalletTransaction = {
            id: generateEntityId('wtx'),
            customerId,
            type: 'debit',
            amount,
            description: `Payment for Bill #${billId}`,
            timestamp: new Date().toISOString(),
            balanceAfter: nextBal,
            referenceBillId: billId,
          };
          setWalletTransactions((txns) => [txn, ...txns]);
          const updated = { ...c, walletBalance: nextBal };
          dbService.syncCustomer(updated);
          return updated;
        }
        return c;
      })
    );

    return true;
  };

  const deleteCustomer = async (id: string) => {
    setCustomers((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveToStorage('customers', next);
      return next;
    });
    await dbService.deleteCustomerRemote(id);
  };

  const clearAllCustomers = () => {
    if (!isAdmin) return;
    setCustomers([]);
    setWalletTransactions([]);
    clearCustomersStorage();
    dbService.clearAllCustomersRemote();
  };

  return (
    <CustomerContext.Provider
      value={{
        customers,
        searchQuery,
        setSearchQuery,
        filteredCustomers,
        getCustomerById,
        findCustomerByPhone,
        addCustomer,
        updateCustomer,
        topUpWallet,
        deductWallet,
        deleteCustomer,
        clearAllCustomers,
        walletTransactions,
        isLoading,
        isSyncing,
      }}
    >
      {children}
    </CustomerContext.Provider>
  );
};

export const useCustomers = (): CustomerContextType => {
  const context = useContext(CustomerContext);
  if (!context) {
    throw new Error('useCustomers must be used within a CustomerProvider');
  }
  return context;
};
