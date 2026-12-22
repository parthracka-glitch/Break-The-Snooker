import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 'md',
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const container = dialogRef.current;
    if (container && !container.contains(document.activeElement)) {
      const firstInput = container.querySelector<HTMLElement>(
        'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled])'
      );
      const firstFocusable =
        firstInput ||
        container.querySelector<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        );
      firstFocusable?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const maxWidthClass = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
  }[maxWidth];

  return (
    <div className="fixed inset-0 z-[50] flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-hidden">
      <div
        className="fixed inset-0 bg-[#050807]/75 backdrop-blur-[3px] transition-opacity duration-150"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? descId : undefined}
        className={`relative w-full ${maxWidthClass} bg-[#161B19] border border-b-0 sm:border-b border-[#2C3732] rounded-t-[16px] sm:rounded-[14px] shadow-tcn-overlay overflow-hidden z-10 flex flex-col max-h-[92dvh] sm:max-h-[90dvh]`}
      >
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 bg-[#161B19] shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-[#33413B]" />
        </div>

        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#26302C] bg-[#121615] shrink-0 gap-2">
          <div className="pr-2 min-w-0">
            <h3 id={titleId} className="text-[16px] sm:text-[17px] font-semibold text-[#F1F5F3] tracking-[-0.015em] leading-[1.25]">
              {title}
            </h3>
            {subtitle && <p id={descId} className="text-[12px] text-[#9AA8A1] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] rounded-[8px] hover:bg-[#1D2421] flex items-center justify-center text-[#9AA8A1] hover:text-[#F1F5F3] transition-colors shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div
          tabIndex={0}
          className={`p-4 sm:p-6 overflow-y-auto overflow-x-clip flex-1 min-h-0 bg-[#161B19] text-[#F1F5F3] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E07A2F]/40 ${
            footer ? '' : 'pb-[max(env(safe-area-inset-bottom,0px),1.25rem)] sm:pb-6'
          }`}
        >
          {children}
        </div>

        {footer && (
          <div className="px-4 sm:px-6 py-3 pb-[max(env(safe-area-inset-bottom,0px),0.75rem)] border-t border-[#26302C] bg-[#121615] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
