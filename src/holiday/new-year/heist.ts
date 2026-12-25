/**
 * Сценарий с логотипом, по кругу:
 * idle — логотип на месте; stolen — вместо него ухмыляется воришка;
 * rescue — Санта приносит логотип обратно, и отсчёт начинается заново.
 */
export type HeistPhase = "idle" | "stolen" | "rescue";

/** Сколько длится каждая часть, в миллисекундах. */
export const HEIST_DURATION_MS: Record<HeistPhase, number> = {
  idle: 120_000,
  stolen: 10_000,
  rescue: 3_500,
};

const NEXT_PHASE: Record<HeistPhase, HeistPhase> = {
  idle: "stolen",
  stolen: "rescue",
  rescue: "idle",
};

export function nextHeistPhase(phase: HeistPhase): HeistPhase {
  return NEXT_PHASE[phase];
}
