// src/tools/getProgress.ts
import { resolveStudent } from "../authz";
import { invalid } from "../errors";
import type { ToolDef } from "../types";
import { isoDate, optStr } from "../validate";
import { STUDENT_ID_SCHEMA } from "./common";

export const getProgress: ToolDef = {
  name: "get_progress",
  description:
    "Get a student's dated progress log entries (what the coach recorded after check-ins), earliest first. `from` and `to` are optional, " +
    "inclusive, and must be YYYY-MM-DD. An empty `entries` list means nothing was logged in that range (or ever, for a brand-new student); " +
    "say so plainly. Errors: invalid_request for a bad date or from > to; forbidden if the student is not the caller's; " +
    "needs_clarification if student_id is needed but missing.",
  input_schema: {
    type: "object",
    properties: {
      student_id: STUDENT_ID_SCHEMA,
      from: { type: "string", description: "Optional start date, inclusive, YYYY-MM-DD." },
      to: { type: "string", description: "Optional end date, inclusive, YYYY-MM-DD." },
    },
    additionalProperties: false,
  },
  handler({ store, caller }, args) {
    const student = resolveStudent(store, caller, optStr(args, "student_id", 20));
    const from = isoDate(args, "from");
    const to = isoDate(args, "to");
    if (from && to && from > to) throw invalid("'from' must not be after 'to'.");
    const entries = (store.progress.get(student.id) ?? [])
      .filter((e) => (!from || e.date >= from) && (!to || e.date <= to))
      .map((e) => ({ log_id: e.logId, student_id: e.studentId, date: e.date, text: e.text }));
    return { entries };
  },
};
