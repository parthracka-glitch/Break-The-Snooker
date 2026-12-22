import { useEffect } from 'react';

/**
 * Registers a window-level Escape key handler while a modal or overlay is active.
 */
export function useEscapeKey(isActive: boolean, onClose: () => void): void {
  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isActive, onClose]);
}
