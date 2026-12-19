// src/views.ts
// Output shapes. Every field a tool may return is listed here, so nothing private can slip through by accident.
import type { DateTime } from "luxon";
import { fmtIST } from "./clock";
import type { Session, Student } from "./types";

export const studentView = (s: Student) => ({
  student_id: s.id,
  name: s.name,
  grade: s.grade,
  coach_id: s.coachId,
  status: s.status,
});

/** A session still stored as "scheduled" whose start has passed has really happened (e.g. S006). */
export const effectiveStatus = (s: Session, now: DateTime): string =>
  s.status === "scheduled" && s.start.toMillis() <= now.toMillis() ? "completed" : s.status;

/** Upcoming = stored scheduled AND starts strictly after now. Cancelled sessions are never upcoming. */
export const isUpcoming = (s: Session, now: DateTime): boolean =>
  s.status === "scheduled" && s.start.toMillis() > now.toMillis();

export const sessionView = (s: Session, now: DateTime) => ({
  session_id: s.id,
  student_id: s.studentId,
  type: s.type,
  mentor_name: s.mentorName,
  start: fmtIST(s.start),
  duration_min: s.durationMin,
  status: effectiveStatus(s, now),
  summary: s.summary,
});
