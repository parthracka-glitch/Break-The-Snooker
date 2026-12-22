import React from 'react';
import { Share, PlusSquare, X, Download } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PWAInstallPrompt: React.FC = () => {
  const [showIOSPrompt, setShowIOSPrompt] = React.useState(false);
  const [deferredPrompt, setDeferredPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = React.useState(false);

  React.useEffect(() => {
    const lastDismissed = localStorage.getItem('tcn_pwa_dismissed');
    if (lastDismissed && Date.now() - parseInt(lastDismissed, 10) < 5 * 24 * 60 * 60 * 1000) {
      setDismissed(true);
      return;
    }
    const isStandalone =
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
    if (isStandalone) return;

    const ua = window.navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
    const isSafari = /Safari/.test(ua) && !/Chrome|CriOS|FxiOS/.test(ua);
    if (isIOS && isSafari) setShowIOSPrompt(true);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    setShowIOSPrompt(false);
    setDeferredPrompt(null);
    localStorage.setItem('tcn_pwa_dismissed', Date.now().toString());
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') setDeferredPrompt(null);
  };

  if (dismissed) return null;

  if (showIOSPrompt) {
    return (
      <div
        role="region"
        aria-label="Install BREAK on iOS"
        className="bg-[#121615] border-b border-[#26302C] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#F1F5F3] relative z-[25]"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-[8px] bg-[#155D43] border border-[#22C55E]/30 flex items-center justify-center shrink-0">
            <span className="font-bold text-[12px] text-[#F1F5F3]">B</span>
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[#F1F5F3]">Install BREAK on iPad / iPhone</div>
            <div className="text-[11px] text-[#9AA8A1] mt-0.5 leading-snug">
              Tap <Share className="inline w-3.5 h-3.5 text-[#E07A2F] mx-0.5 -mt-0.5" aria-hidden="true" /> <strong>Share</strong>, then <strong>Add to Home Screen</strong> <PlusSquare className="inline w-3.5 h-3.5 text-[#F1F5F3] mx-0.5 -mt-0.5" aria-hidden="true" />.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="min-w-[36px] min-h-[36px] rounded-[8px] text-[#819189] hover:text-[#F1F5F3] hover:bg-[#1D2421] flex items-center justify-center transition-colors shrink-0"
          aria-label="Dismiss banner"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  if (deferredPrompt) {
    return (
      <div
        role="region"
        aria-label="Install BREAK App"
        className="bg-[#121615] border-b border-[#26302C] px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[#F1F5F3] relative z-[25]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-[8px] bg-[#155D43] text-[#F1F5F3] flex items-center justify-center shrink-0 font-bold text-[12px]">
            B
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[#F1F5F3] truncate">Install BREAK Operations Suite</div>
            <div className="text-[11px] text-[#9AA8A1] truncate">Run as a standalone desktop or tablet app.</div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleInstallClick}
            className="min-h-[36px] flex items-center gap-1.5 bg-[#155D43] hover:bg-[#1B7354] text-[#F1F5F3] font-semibold text-xs px-3 rounded-[8px] whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Install</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-[#819189] hover:text-[#F1F5F3] hover:bg-[#1D2421] transition-colors"
            aria-label="Dismiss banner"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
