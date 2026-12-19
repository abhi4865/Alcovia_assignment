// src/tools/rescheduleSession.ts
import { resolveSession } from "../authz";
import { fmtIST, hasExplicitOffset, parseInstant, toIST } from "../clock";
import { clarify, invalid } from "../errors";
import { checkReschedule } from "../policy";
import type { ToolDef } from "../types";
import { str } from "../validate";
import { sessionView } from "../views";

const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export const rescheduleSession: ToolDef = {
  name: "reschedule_session",
  description:
    "Move one upcoming mentor session to a new time. This changes a real family's week, so call it only when the user has clearly asked for " +
    "a specific new date AND time. `new_datetime` must be ISO 8601 with an explicit UTC offset, e.g. 2026-12-28T17:30:00+05:30 (or ending in Z). " +
    "If the user gave no timezone do not assume one: a datetime without an offset returns needs_clarification and nothing changes, so ask them. " +
    "Rules: at least 12 hours before the session's current start; at most 3 reschedules per student per calendar month; the session must be " +
    "scheduled and in the future (not past, completed or cancelled); the new time must be in the future, outside the winter break " +
    "(30 Dec - 3 Jan) and free for both the student and the mentor. A refused call returns invalid_request with the reason and changes nothing: " +
    "relay the reason to the user and do not retry with tricks. Access is checked through the session's own student. " +
    "Other errors: not_found (no such session), forbidden (not the caller's student). Returns the updated session.",
  input_schema: {
    type: "object",
    properties: {
      session_id: { type: "string", description: "Session ID such as S005, taken from list_sessions." },
      new_datetime: {
        type: "string",
        description: "New start time, ISO 8601 with offset, e.g. 2026-12-28T17:30:00+05:30.",
      },
    },
    required: ["session_id", "new_datetime"],
    additionalProperties: false,
  },
  handler({ store, caller }, args) {
    const sessionId = str(args, "session_id", 20);
    const raw = str(args, "new_datetime", 64);
    const session = resolveSession(store, caller, sessionId); // authz first, so errors never depend on other inputs

    if (!DATETIME_RE.test(raw)) throw invalid("'new_datetime' must be an ISO 8601 date-time, e.g. 2026-12-28T17:30:00+05:30.");
    const parsed = parseInstant(raw);
    if (!parsed) throw invalid("'new_datetime' is not a valid date-time.");
    if (!hasExplicitOffset(raw)) {
      throw clarify(
        "'new_datetime' has no timezone offset, so the exact time is ambiguous. Ask the user which timezone they mean " +
          "(India time is +05:30) and call again with an explicit offset.",
      );
    }

    checkReschedule(store, session, parsed); // throws on any refusal; nothing has been changed yet

    const from = fmtIST(session.start);
    session.start = toIST(parsed);
    store.appendAction({
      type: "reschedule_session",
      at: fmtIST(store.now),
      caller_id: caller.id,
      role: caller.role,
      student_id: session.studentId,
      session_id: session.id,
      from,
      to: fmtIST(session.start),
    });
    return { session: sessionView(session, store.now) };
  },
};
