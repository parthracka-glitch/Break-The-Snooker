/**
 * Structured client diagnostic logger with PII/secret redaction and bounded in-memory ring buffer.
 */

export type LogLevel = 'info' | 'warn' | 'error';

export interface DiagnosticEntry {
  timestamp: string;
  level: LogLevel;
  scope: string;
  message: string;
  detail?: string;
}

const MAX_DIAGNOSTIC_ENTRIES = 50;
const entries: DiagnosticEntry[] = [];

export function redactSensitiveText(input: unknown): string {
  const raw =
    input instanceof Error
      ? `${input.name}: ${input.message}`
      : typeof input === 'string'
      ? input
      : (() => {
          try {
            return JSON.stringify(input);
          } catch {
            return String(input);
          }
        })();

  return raw
    .replace(/(21st_sk_[a-zA-Z0-9_-]+)/g, '21st_sk_[REDACTED]')
    .replace(/(sb_(?:publishable|secret)_[a-zA-Z0-9_-]+)/g, 'sb_[REDACTED]')
    .replace(/(eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+)/g, '[JWT_REDACTED]')
    .replace(/(pin["':=\s]+)("\d{4,8}"|\d{4,8})/gi, '$1[PIN_REDACTED]')
    .replace(/\b([6-9]\d{2})\d{4}(\d{3})\b/g, '$1****$2');
}

function pushEntry(level: LogLevel, scope: string, message: string, detail?: unknown): DiagnosticEntry {
  const entry: DiagnosticEntry = {
    timestamp: new Date().toISOString(),
    level,
    scope,
    message: redactSensitiveText(message),
    detail: detail !== undefined ? redactSensitiveText(detail).slice(0, 400) : undefined,
  };
  entries.push(entry);
  if (entries.length > MAX_DIAGNOSTIC_ENTRIES) {
    entries.shift();
  }
  return entry;
}

export const logger = {
  info(scope: string, message: string, detail?: unknown): void {
    const entry = pushEntry('info', scope, message, detail);
    if (import.meta?.env?.DEV) {
      console.info(`[${entry.scope}] ${entry.message}`);
    }
  },
  warn(scope: string, message: string, detail?: unknown): void {
    const entry = pushEntry('warn', scope, message, detail);
    console.warn(`[${entry.scope}] ${entry.message}`, entry.detail || '');
  },
  error(scope: string, message: string, detail?: unknown): void {
    const entry = pushEntry('error', scope, message, detail);
    console.error(`[${entry.scope}] ${entry.message}`, entry.detail || '');
  },
  getRecentDiagnostics(): DiagnosticEntry[] {
    return [...entries];
  },
  clearDiagnostics(): void {
    entries.length = 0;
  },
};
