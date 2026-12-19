// src/clock.ts
// All time maths goes through Luxon with explicit zones. The system clock is never read:
// "now" comes from data/meta.json (see Store.now).
import { DateTime } from "luxon";

export const DISPLAY_ZONE = "Asia/Kolkata";

/** Parse an ISO-8601 string keeping its own offset. Returns null when invalid. */
export function parseInstant(iso: string): DateTime | null {
  const dt = DateTime.fromISO(iso.trim(), { setZone: true });
  return dt.isValid ? dt : null;
}

/** True when the string ends in Z or a +hh:mm / +hhmm offset. */
export function hasExplicitOffset(s: string): boolean {
  return /(Z|[+-]\d{2}:?\d{2})$/i.test(s.trim());
}

export const toIST = (dt: DateTime): DateTime => dt.setZone(DISPLAY_ZONE);
/** e.g. 2026-12-21T11:30:00+05:30 */
export const fmtIST = (dt: DateTime): string => toIST(dt).toFormat("yyyy-MM-dd'T'HH:mm:ssZZ");
export const istDate = (dt: DateTime): string => toIST(dt).toFormat("yyyy-MM-dd");
export const istMonth = (dt: DateTime): string => toIST(dt).toFormat("yyyy-MM");
