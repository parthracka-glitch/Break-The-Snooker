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
    const lastDismissed = localStorage.getItem('bts_pwa_dismissed');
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
    localStorage.setItem('bts_pwa_dismissed', Date.now().toString());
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
        className="mx-4 mt-3 sm:mx-6 rounded-[12px] bg-[#DCEFFA] border border-[#C4DFEF] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[#10243A] relative z-[25] shadow-tcn-sm"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-[8px] bg-[#1769AA] text-[#FFFFFF] flex items-center justify-center shrink-0">
            <span className="font-extrabold text-[10px] tracking-tight">BTS</span>
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[#10243A]">Install BREAK on iPad / iPhone</div>
            <div className="text-[11px] text-[#567C8E] mt-0.5 leading-snug">
              Tap <Share className="inline w-3.5 h-3.5 text-[#1769AA] mx-0.5 -mt-0.5" aria-hidden="true" /> <strong>Share</strong>, then <strong>Add to Home Screen</strong> <PlusSquare className="inline w-3.5 h-3.5 text-[#10243A] mx-0.5 -mt-0.5" aria-hidden="true" />.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="min-w-[36px] min-h-[36px] rounded-[8px] text-[#567C8E] hover:text-[#10243A] hover:bg-[#D1EAF7] flex items-center justify-center transition-colors shrink-0"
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
        className="mx-4 mt-3 sm:mx-6 rounded-[12px] bg-[#DCEFFA] border border-[#C4DFEF] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[#10243A] relative z-[25] shadow-tcn-sm"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-[8px] bg-[#1769AA] text-[#FFFFFF] flex items-center justify-center shrink-0 font-extrabold text-[10px] tracking-tight">
            BTS
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-[#10243A] truncate">Install BREAK Operations Suite</div>
            <div className="text-[11px] text-[#567C8E] truncate">Run as a standalone desktop or tablet app.</div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleInstallClick}
            className="min-h-[36px] flex items-center gap-1.5 bg-[#1769AA] hover:bg-[#10243A] active:bg-[#0A568F] text-[#FFFFFF] font-semibold text-xs px-3.5 rounded-[8px] whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Install</span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-[8px] text-[#567C8E] hover:text-[#10243A] hover:bg-[#D1EAF7] transition-colors"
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
