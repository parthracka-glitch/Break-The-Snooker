import { TableSession } from '../types/table.types';

/**
 * Calculates accurate active elapsed seconds for a table session.
 * Excludes paused intervals.
 */
export function calculateElapsedSeconds(session: TableSession): number {
  if (!session || !session.startTime) return 0;

  const startMs = new Date(session.startTime).getTime();
  const nowMs = session.endTime ? new Date(session.endTime).getTime() : Date.now();
  
  // Total raw duration between start and now (or end)
  let rawElapsedMs = nowMs - startMs;

  // Subtract already finalized paused duration
  rawElapsedMs -= (session.totalPausedDurationMs || 0);

  // If currently paused, subtract the time spent in the active pause state
  if (session.status === 'paused' && session.pausedAt) {
    const currentPauseMs = nowMs - new Date(session.pausedAt).getTime();
    if (currentPauseMs > 0) {
      rawElapsedMs -= currentPauseMs;
    }
  }

  const seconds = Math.floor(rawElapsedMs / 1000);
  return seconds > 0 ? seconds : 0;
}

/**
 * Calculates game charges on an exact per-minute basis:
 * - Table charge = total active minutes * price per minute.
 * - Price per minute is either customRatePerMinute or derived from ratePerHour / 60
 *   (e.g., ₹150/hr = ₹2.50/min, ₹180/hr = ₹3.00/min, ₹300/hr = ₹5.00/min).
 * - Minimum duration threshold (minMinutes) is applied if configured (default 0).
 * - Total bill is rounded to the nearest integer rupee using Math.round.
 *
 * Examples:
 *   Rate ₹150/hr (₹2.50/min):
 *     10 mins -> 10 * 2.50 = ₹25
 *     24 mins -> 24 * 2.50 = ₹60
 *     45 mins -> 45 * 2.50 = ₹112.50 -> ₹113
 *     60 mins -> 60 * 2.50 = ₹150
 *     75 mins -> 75 * 2.50 = ₹187.50 -> ₹188
 *
 *   Rate ₹300/hr (₹5.00/min):
 *     30 mins -> 30 * 5.00 = ₹150
 *     75 mins -> 75 * 5.00 = ₹375
 */
export const EXTRA_PLAYER_THRESHOLD = 4;
export const EXTRA_PLAYER_FEE = 30;

export function calculateExtraPlayerCharge(playersCount: number): {
  extraPlayers: number;
  extraPlayerFee: number;
} {
  const safePlayers = Math.max(1, Math.floor(playersCount || 1));
  const extraPlayers = Math.max(0, safePlayers - EXTRA_PLAYER_THRESHOLD);
  return {
    extraPlayers,
    extraPlayerFee: extraPlayers * EXTRA_PLAYER_FEE,
  };
}

/**
 * Exact integer-paise calculation for exact-seconds billing (zero float drift):
 *   amount_paise = floor((elapsed_seconds * round(rate_per_hour * 100) + 1800) / 3600)
 * Applies half-up rounding to 1 paise (₹0.01) with 0s grace period.
 *
 * Pool (₹200/hr):   15m = ₹50.00, 30m = ₹100.00, 31m10s = ₹103.89
 * Snooker (₹300/hr): 15m = ₹75.00, 30m = ₹150.00, 31m10s = ₹155.83
 */
export function calculateExactSecondsChargePaise(
  elapsedSeconds: number,
  ratePerHour: number
): number {
  const safeSeconds = Math.max(0, Math.floor(Number(elapsedSeconds) || 0));
  const ratePaisePerHour = Math.round(Math.max(0, Number(ratePerHour) || 0) * 100);
  if (safeSeconds === 0 || ratePaisePerHour === 0) return 0;
  return Math.floor((safeSeconds * ratePaisePerHour + 1800) / 3600);
}

export function calculateSessionCharge(
  elapsedSeconds: number,
  ratePerHour: number,
  minMinutes: number = 0,
  customRatePerMinute?: number,
  billingMode: 'per_minute' | 'exact_seconds' = 'per_minute'
): {
  billedSeconds: number;
  billedMinutes: number;
  billedHours: number;
  ratePerMinute: number;
  amountPaise: number;
  amount: number;
} {
  const safeSeconds = Math.max(0, Math.floor(Number(elapsedSeconds) || 0));

  if (billingMode === 'exact_seconds') {
    // Exact elapsed seconds, 0s grace period, integer paise math (two decimals)
    const amountPaise = calculateExactSecondsChargePaise(safeSeconds, ratePerHour);
    const amount = amountPaise / 100;
    const billedMinutes = Number((safeSeconds / 60).toFixed(2));
    const billedHours = Number((safeSeconds / 3600).toFixed(4));
    const ratePerMinute = Number((ratePerHour / 60).toFixed(2));
    return {
      billedSeconds: safeSeconds,
      billedMinutes,
      billedHours,
      ratePerMinute,
      amountPaise,
      amount,
    };
  }

  const elapsedMinutes = Math.floor(safeSeconds / 60);

  const effectiveMinMinutes = minMinutes > 0 ? minMinutes : 0;
  const billedMinutes = Math.max(effectiveMinMinutes, elapsedMinutes);

  const derivedPerMinute = Number((ratePerHour / 60).toFixed(2));
  const hasExplicitCustomRate =
    typeof customRatePerMinute === 'number' &&
    customRatePerMinute > 0 &&
    Math.abs(customRatePerMinute - derivedPerMinute) > 0.001;

  // Use exact ratePerHour / 60 when customRatePerMinute is the rounded display rate (e.g. 4.17 for ₹250/hr)
  // so 60 mins = ₹250, 120 mins = ₹500, and every extra minute is auto-calculated cleanly.
  const ratePerMinute = hasExplicitCustomRate ? customRatePerMinute! : derivedPerMinute;
  const exactMultiplier = hasExplicitCustomRate ? customRatePerMinute! : ratePerHour / 60;

  const amount = Math.round(billedMinutes * exactMultiplier);
  const amountPaise = amount * 100;
  const billedHours = Number((billedMinutes / 60).toFixed(1));

  return {
    billedSeconds: billedMinutes * 60,
    billedMinutes,
    billedHours,
    ratePerMinute,
    amountPaise,
    amount,
  };
}

export function calculateOvertimeBreakdown(
  billedMinutes: number,
  plannedDurationMinutes: number | undefined,
  ratePerHour: number,
  customRatePerMinute?: number,
  billingMode: 'per_minute' | 'exact_seconds' = 'per_minute'
): {
  overtimeMinutes: number;
  overtimeCharge: number;
} {
  if (!plannedDurationMinutes || plannedDurationMinutes <= 0 || billedMinutes <= plannedDurationMinutes) {
    return { overtimeMinutes: 0, overtimeCharge: 0 };
  }
  const overtimeMinutes = Number((billedMinutes - plannedDurationMinutes).toFixed(2));
  const { amountPaise: fullPaise } = calculateSessionCharge(
    Math.round(billedMinutes * 60),
    ratePerHour,
    0,
    customRatePerMinute,
    billingMode
  );
  const { amountPaise: basePaise } = calculateSessionCharge(
    Math.round(plannedDurationMinutes * 60),
    ratePerHour,
    0,
    customRatePerMinute,
    billingMode
  );
  return {
    overtimeMinutes,
    overtimeCharge: Math.max(0, fullPaise - basePaise) / 100,
  };
}
