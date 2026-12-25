import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Download, Home } from 'lucide-react';
import { logger } from '../../utils/logger';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    logger.error('ErrorBoundary', error.message || 'Unhandled render exception', {
      name: error.name,
      componentStack: errorInfo?.componentStack?.slice(0, 300),
    });
    this.setState({ errorInfo });
  }

  public componentDidUpdate(prevProps: Props) {
    if (prevProps.fallbackTitle !== this.props.fallbackTitle && this.state.hasError) {
      this.setState({ hasError: false, error: null, errorInfo: null });
    }
  }

  private handleReload = () => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistrations().then((regs) => {
        regs.forEach((r) => r.unregister());
      });
    }
    if ('caches' in window) {
      caches.keys().then((keys) => keys.forEach((k) => caches.delete(k)));
    }
    window.location.reload();
  };

  private handleResetState = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  private handleExportBackup = () => {
    try {
      const backupData: Record<string, string | null> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('tcn_') || key.startsWith('brk_'))) {
          backupData[key] = localStorage.getItem(key);
        }
      }
      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `break_crash_recovery_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert('Unable to export local storage backup.');
    }
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#EAF5FC] flex items-center justify-center p-4">
          <div className="bg-[#FFFFFF] border border-[#D4E5F0] rounded-[14px] p-6 sm:p-8 max-w-lg w-full shadow-tcn-overlay text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-[#1769AA]/15 border border-[#1769AA]/35 text-[#1769AA] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div>
              <h2 className="text-[18px] font-semibold text-[#10243A]">
                {this.props.fallbackTitle || 'Terminal Interrupted'}
              </h2>
              <p className="text-[14px] text-[#567C8E] mt-2 leading-relaxed">
                A rendering glitch occurred in this view. All live tables, ongoing timers, and orders remain safely persisted in local storage.
              </p>
            </div>

            {this.state.error && (
              <div className="bg-[#EAF5FC] p-3 rounded-[8px] text-left border border-[#E2F0F9] max-h-48 overflow-y-auto space-y-1">
                <p className="text-[12px] font-mono text-[#C53045] break-words font-semibold">
                  {this.state.error.name}: {this.state.error.message}
                </p>
                {import.meta.env.DEV && this.state.error.stack && (
                  <pre className="text-[11px] font-mono text-[#567C8E] whitespace-pre-wrap max-h-24 overflow-y-auto">
                    {this.state.error.stack}
                  </pre>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-2">
              <button
                type="button"
                onClick={this.handleResetState}
                className="min-h-[42px] px-4 rounded-[10px] bg-[#1769AA] hover:bg-[#10243A] text-[#FFFFFF] text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                Resume View
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="min-h-[42px] px-4 rounded-[10px] border border-[#D4E5F0] bg-[#EAF5FC] hover:bg-[#E2F0F9] text-[#10243A] text-[13px] font-medium flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Home className="w-4 h-4" />
                Reload Terminal
              </button>
              <button
                type="button"
                onClick={this.handleExportBackup}
                className="min-h-[42px] px-3 rounded-[10px] border border-[#E2F0F9] hover:bg-[#EAF5FC] text-[#567C8E] text-[13px] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Save Backup
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
