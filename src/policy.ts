// src/policy.ts
// Reschedule rules. Source of truth: FAQ F017 (newer than F002) and F016 (winter break).
import { DateTime } from "luxon";
import { DISPLAY_ZONE, istMonth } from "./clock";
import { invalid } from "./errors";
import type { Store } from "./store";
import type { Session } from "./types";

export const MIN_NOTICE_HOURS = 12;
export const MAX_RESCHEDULES_PER_MONTH = 3;
/** F016: no sessions from 30 Dec to 3 Jan, both days inclusive, in IST. */
export const WINTER_BREAK = { from: "2026-12-30", toInclusive: "2027-01-03" };
/** Optional extras: refuse overlaps with the student's other sessions and with the mentor's other sessions. */
export const CHECK_STUDENT_OVERLAP = true;
export const CHECK_MENTOR_CONFLICT = true;

const BREAK_START_MS = DateTime.fromISO(`${WINTER_BREAK.from}T00:00:00`, { zone: DISPLAY_ZONE }).toMillis();
const BREAK_END_MS = DateTime.fromISO(`${WINTER_BREAK.toInclusive}T00:00:00`, { zone: DISPLAY_ZONE })
  .plus({ days: 1 })
  .toMillis();
const HOUR_MS = 3_600_000;
const MIN_MS = 60_000;

const span = (s: Session) => [s.start.toMillis(), s.start.toMillis() + s.durationMin * MIN_MS] as const;
const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;

/** Throws invalid_request with the reason when the move must be refused. Must run before any mutation. */
export function checkReschedule(store: Store, session: Session, newStart: DateTime): void {
  const now = store.now.toMillis();
  const curStart = session.start.toMillis();

  if (session.status === "cancelled") throw invalid("This session is cancelled and cannot be rescheduled.");
  if (session.status !== "scheduled" || curStart <= now) {
    throw invalid("This session has already taken place and cannot be rescheduled.");
  }

  const minsLeft = Math.floor((curStart - now) / MIN_MS);
  if (curStart - now < MIN_NOTICE_HOURS * HOUR_MS) {
    throw invalid(
      `Rescheduling needs at least ${MIN_NOTICE_HOURS} hours' notice; this session starts in ${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m.`,
    );
  }

  const newMs = newStart.toMillis();
  if (newMs <= now) throw invalid("The new time must be in the future.");
  if (newMs === curStart) throw invalid("The session is already scheduled at that time.");

  const newEnd = newMs + session.durationMin * MIN_MS;
  if (overlaps(newMs, newEnd, BREAK_START_MS, BREAK_END_MS)) {
    throw invalid("There are no sessions during the winter break (30 December to 3 January). Choose another time.");
  }

  const used = store.countActions("reschedule_session", session.studentId, istMonth(store.now));
  if (used >= MAX_RESCHEDULES_PER_MONTH) {
    throw invalid(`This student has already used all ${MAX_RESCHEDULES_PER_MONTH} reschedules allowed this month.`);
  }

  for (const other of store.sessions) {
    if (other.id === session.id || other.status !== "scheduled") continue;
    const [oStart, oEnd] = span(other);
    if (!overlaps(newMs, newEnd, oStart, oEnd)) continue;
    if (CHECK_STUDENT_OVERLAP && other.studentId === session.studentId) {
      throw invalid(`That time overlaps another session for this student (${other.id}). Choose another time.`);
    }
    // Deliberately vague: the other session may belong to a different family.
    if (CHECK_MENTOR_CONFLICT && other.mentorId === session.mentorId) {
      throw invalid("The mentor is not available at that time. Choose another time.");
    }
  }
}
