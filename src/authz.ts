// src/authz.ts
// The ONLY place access is decided. Every tool gets its student/session through resolveStudent / resolveSession.
// Access always comes from the link data, never from ID arithmetic.
import { clarify, forbidden, invalid, notFound } from "./errors";
import type { Store } from "./store";
import type { Caller, Role, Session, Student } from "./types";

const normId = (s: string) => s.trim().toUpperCase();

/** Unknown caller, or caller_id that does not belong to the claimed role -> forbidden (never not_found). */
export function identify(store: Store, role: Role, rawCallerId: string): Caller {
  const id = normId(rawCallerId);
  const known =
    role === "teen" ? store.students.has(id) : role === "parent" ? store.parents.has(id) : store.coaches.has(id);
  if (!known) throw forbidden("The caller could not be verified for this role.");
  return { role, id };
}

/** Teen: self. Parent: linked in BOTH students.json and parents.json. Coach: listed AND assigned (coach_id). */
export function accessibleStudentIds(store: Store, caller: Caller): string[] {
  let ids: string[] = [];
  if (caller.role === "teen") {
    ids = store.students.has(caller.id) ? [caller.id] : [];
  } else if (caller.role === "parent") {
    ids = (store.parents.get(caller.id)?.studentIds ?? []).filter((sid) =>
      store.students.get(sid)?.parentIds.includes(caller.id),
    );
  } else {
    ids = (store.coaches.get(caller.id)?.studentIds ?? []).filter((sid) => store.students.get(sid)?.coachId === caller.id);
  }
  return [...new Set(ids)].sort();
}

/**
 * Turn an optional student_id argument into a Student the caller may act for.
 * Order: default -> exists (not_found) -> accessible (forbidden). Messages never mention other families.
 */
export function resolveStudent(store: Store, caller: Caller, rawId?: string): Student {
  const mine = accessibleStudentIds(store, caller);
  let id: string;
  if (rawId === undefined) {
    if (caller.role === "teen") id = caller.id;
    else if (caller.role === "parent" && mine.length === 1) id = mine[0];
    else if (mine.length === 0) throw notFound("No students are linked to this account.");
    else throw clarify(`Which student? Pass student_id. You can act for: ${mine.join(", ")}.`);
  } else {
    if (rawId === "") throw invalid("'student_id' must not be empty.");
    id = normId(rawId);
  }
  const student = store.students.get(id);
  if (!student) throw notFound(`No student with id ${id}.`);
  if (!mine.includes(id)) throw forbidden("You do not have access to this student.");
  return student;
}

/** Sessions are authorised through the session's own student, never through a caller-supplied student id. */
export function resolveSession(store: Store, caller: Caller, rawSessionId: string): Session {
  const id = normId(rawSessionId);
  const session = store.sessions.find((s) => s.id === id);
  if (!session) throw notFound(`No session with id ${id}.`);
  resolveStudent(store, caller, session.studentId); // throws forbidden if it is not the caller's student
  return session;
}

/** Internal FAQs (audience "internal") are for coaches only. */
export const canSeeInternalFaqs = (caller: Caller): boolean => caller.role === "coach";
