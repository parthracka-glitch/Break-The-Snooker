import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

interface ToastContextType {
  toasts: ToastItem[];
  addToast: (toast: Omit<ToastItem, 'id'>) => string;
  removeToast: (id: string) => void;
  success: (message: string, title?: string) => string;
  error: (message: string, title?: string) => string;
  warning: (message: string, title?: string) => string;
  info: (message: string, title?: string) => string;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ type, title, message, duration = 4000 }: Omit<ToastItem, 'id'>) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, type, title, message, duration }]);

      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
      return id;
    },
    [removeToast]
  );

  const success = useCallback(
    (message: string, title = 'Operation Successful') => addToast({ type: 'success', title, message }),
    [addToast]
  );

  const error = useCallback(
    (message: string, title = 'Attention Required') => addToast({ type: 'error', title, message, duration: 6000 }),
    [addToast]
  );

  const warning = useCallback(
    (message: string, title = 'Warning') => addToast({ type: 'warning', title, message }),
    [addToast]
  );

  const info = useCallback(
    (message: string, title = 'Notice') => addToast({ type: 'info', title, message }),
    [addToast]
  );

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast, success, error, warning, info }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextType => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within a ToastProvider');
  return ctx;
};

const ToastContainer: React.FC<{ toasts: ToastItem[]; onDismiss: (id: string) => void }> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-[max(env(safe-area-inset-top,0px),0.75rem)] sm:top-4 right-3 left-3 sm:left-auto sm:right-4 z-[70] flex flex-col gap-2 sm:max-w-sm sm:w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const config = {
          success: {
            icon: CheckCircle2,
            iconClass: 'text-[#4ADE80]',
            badgeBg: 'bg-[#22C55E]/15 border-[#22C55E]/30',
          },
          error: {
            icon: AlertCircle,
            iconClass: 'text-[#FCA5A5]',
            badgeBg: 'bg-[#EF4444]/15 border-[#EF4444]/30',
          },
          warning: {
            icon: AlertTriangle,
            iconClass: 'text-[#F29D5C]',
            badgeBg: 'bg-[#E07A2F]/15 border-[#E07A2F]/35',
          },
          info: {
            icon: Info,
            iconClass: 'text-[#60A5FA]',
            badgeBg: 'bg-[#3B82F6]/15 border-[#3B82F6]/30',
          },
        }[toast.type];

        const IconComponent = config.icon;

        return (
          <div
            key={toast.id}
            className="pointer-events-auto bg-[#161B19] border border-[#2C3732] rounded-[12px] p-3 shadow-tcn-overlay flex items-start gap-2.5"
            role="alert"
          >
            <div className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 border ${config.badgeBg}`}>
              <IconComponent className={`w-4 h-4 ${config.iconClass}`} aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0 pr-1 pt-0.5">
              <h4 className="text-[13px] font-semibold text-[#F1F5F3] leading-tight">{toast.title}</h4>
              {toast.message && (
                <p className="text-[12px] text-[#9AA8A1] mt-0.5 leading-normal break-words">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="min-w-[36px] min-h-[36px] -my-1 -mr-1 text-[#819189] hover:text-[#F1F5F3] rounded-[8px] hover:bg-[#1D2421] flex items-center justify-center transition-colors shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
