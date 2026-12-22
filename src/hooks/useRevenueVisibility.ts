import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'brk_hide_total_revenue';
const EVENT_NAME = 'brk_revenue_visibility_change';

/**
 * Persisted toggle allowing admins to show or mask total revenue figures across views.
 */
export function useRevenueVisibility(): {
  isRevenueHidden: boolean;
  toggleRevenueVisibility: () => void;
} {
  const [isRevenueHidden, setIsRevenueHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const sync = () => {
      try {
        setIsRevenueHidden(localStorage.getItem(STORAGE_KEY) === '1');
      } catch {
        // ignore
      }
    };
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggleRevenueVisibility = useCallback(() => {
    setIsRevenueHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
        window.dispatchEvent(new Event(EVENT_NAME));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  return { isRevenueHidden, toggleRevenueVisibility };
}
