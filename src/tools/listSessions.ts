// src/tools/listSessions.ts
import { resolveStudent } from "../authz";
import { invalid } from "../errors";
import type { ToolDef } from "../types";
import { optStr } from "../validate";
import { isUpcoming, sessionView } from "../views";
import { STUDENT_ID_SCHEMA } from "./common";

export const listSessions: ToolDef = {
  name: "list_sessions",
  description:
    "List a student's mentor sessions, earliest first, all times in IST (+05:30). status=upcoming: scheduled sessions that start after now " +
    "(cancelled sessions are never upcoming). status=past: every session that has already started (completed, or cancelled in the past). " +
    "Omit status for everything, cancelled ones included (shown with status 'cancelled'). `summary` is the family-facing summary and is null " +
    "when none was written - do not make one up. Use a returned session_id with reschedule_session. " +
    "Errors: forbidden if the student is not the caller's; not_found if the student does not exist; needs_clarification if student_id is needed but missing.",
  input_schema: {
    type: "object",
    properties: {
      student_id: STUDENT_ID_SCHEMA,
      status: { type: "string", enum: ["upcoming", "past"], description: "Optional filter. Omit to get all sessions." },
    },
    additionalProperties: false,
  },
  handler({ store, caller }, args) {
    const student = resolveStudent(store, caller, optStr(args, "student_id", 20));
    const status = optStr(args, "status", 20);
    if (status !== undefined && status !== "upcoming" && status !== "past") {
      throw invalid("'status' must be 'upcoming' or 'past' (or omitted for all sessions).");
    }
    const nowMs = store.now.toMillis();
    const sessions = store.sessions
      .filter((s) => s.studentId === student.id)
      .filter((s) => (status === "upcoming" ? isUpcoming(s, store.now) : status === "past" ? s.start.toMillis() <= nowMs : true))
      .sort((a, b) => a.start.toMillis() - b.start.toMillis() || a.id.localeCompare(b.id));
    return { sessions: sessions.map((s) => sessionView(s, store.now)) };
  },
};
