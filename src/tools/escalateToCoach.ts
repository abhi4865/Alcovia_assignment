// src/tools/escalateToCoach.ts
import { resolveStudent } from "../authz";
import { fmtIST } from "../clock";
import { notFound } from "../errors";
import type { ToolDef } from "../types";
import { optStr, str } from "../validate";
import { STUDENT_ID_SCHEMA } from "./common";

export const escalateToCoach: ToolDef = {
  name: "escalate_to_coach",
  description:
    "Create a task for the student's coach when the user needs a human: changing mentor, a complaint, a refund or payment issue, a worry about " +
    "progress, or anything you cannot answer or do with the other tools. Nothing is sent to anyone; the coach sees the task. " +
    "`reason` is a short label: suggested values are mentor_change, schedule_conflict, refund_request, complaint, progress_concern, other " +
    "(any short non-empty text is accepted). `summary` must stand on its own in 1-3 sentences because the coach will not see this chat. " +
    "Do not call it twice for the same request. Errors: forbidden (not the caller's student), invalid_request (empty reason or summary), " +
    "needs_clarification (student_id needed but missing). Returns task_id, student_id, coach_id and reason.",
  input_schema: {
    type: "object",
    properties: {
      student_id: STUDENT_ID_SCHEMA,
      reason: { type: "string", description: "Short label, e.g. mentor_change, schedule_conflict, refund_request, complaint, progress_concern, other." },
      summary: { type: "string", description: "Self-contained 1-3 sentence description of what the user needs." },
    },
    required: ["reason", "summary"],
    additionalProperties: false,
  },
  handler({ store, caller }, args) {
    const student = resolveStudent(store, caller, optStr(args, "student_id", 20));
    const reason = str(args, "reason", 100);
    const summary = str(args, "summary", 2000);
    if (!store.coaches.has(student.coachId)) throw notFound("This student has no coach assigned.");

    const taskId = store.nextId("task");
    store.appendAction({
      type: "escalate_to_coach",
      at: fmtIST(store.now),
      caller_id: caller.id,
      role: caller.role,
      student_id: student.id,
      task_id: taskId,
      coach_id: student.coachId,
      reason,
      summary,
    });
    return { task: { task_id: taskId, student_id: student.id, coach_id: student.coachId, reason } };
  },
};
