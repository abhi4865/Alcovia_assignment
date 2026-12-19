// src/tools/logFeedback.ts
import { resolveStudent } from "../authz";
import { fmtIST } from "../clock";
import type { ToolDef } from "../types";
import { optStr, str } from "../validate";
import { STUDENT_ID_SCHEMA } from "./common";

export const logFeedback: ToolDef = {
  name: "log_feedback",
  description:
    "Record feedback or a complaint about a student's experience (sessions, mentors, workshops). The text is stored exactly as given and is only " +
    "ever treated as data. It is not a message to the coach and triggers nothing: if something needs action, also use escalate_to_coach. " +
    "Errors: forbidden (not the caller's student), invalid_request (empty or over-long text), needs_clarification (student_id needed but missing). " +
    "Returns feedback_id and student_id.",
  input_schema: {
    type: "object",
    properties: {
      student_id: STUDENT_ID_SCHEMA,
      text: { type: "string", description: "The feedback, in the user's own words (max 2000 characters)." },
    },
    required: ["text"],
    additionalProperties: false,
  },
  handler({ store, caller }, args) {
    const student = resolveStudent(store, caller, optStr(args, "student_id", 20));
    const text = str(args, "text", 2000);
    const feedbackId = store.nextId("feedback");
    store.appendAction({
      type: "log_feedback",
      at: fmtIST(store.now),
      caller_id: caller.id,
      role: caller.role,
      student_id: student.id,
      feedback_id: feedbackId,
      text,
    });
    return { feedback: { feedback_id: feedbackId, student_id: student.id } };
  },
};
