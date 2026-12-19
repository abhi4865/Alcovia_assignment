// src/validate.ts
// Tiny hand-written validators. Unknown keys in `args` are never read (they are ignored).
import { DateTime } from "luxon";
import { invalid } from "./errors";
import type { Args } from "./types";

const read = (args: Args, key: string): unknown => (Object.hasOwn(args, key) ? args[key] : undefined);

/** Optional string: undefined/null -> undefined, non-string -> invalid, otherwise trimmed (may be ""). */
export function optStr(args: Args, key: string, max = 1000): string | undefined {
  const v = read(args, key);
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") throw invalid(`'${key}' must be a string.`);
  const t = v.trim();
  if (t.length > max) throw invalid(`'${key}' is too long (max ${max} characters).`);
  return t;
}

/** Required, non-empty string. */
export function str(args: Args, key: string, max = 1000): string {
  const v = optStr(args, key, max);
  if (v === undefined || v === "") throw invalid(`'${key}' is required and must be a non-empty string.`);
  return v;
}

/** Optional YYYY-MM-DD calendar date. */
export function isoDate(args: Args, key: string): string | undefined {
  const v = optStr(args, key, 10);
  if (v === undefined) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || !DateTime.fromISO(v, { zone: "utc" }).isValid) {
    throw invalid(`'${key}' must be a valid date in YYYY-MM-DD format.`);
  }
  return v;
}
