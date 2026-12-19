// src/tools/common.ts
export const STUDENT_ID_SCHEMA = {
  type: "string",
  description:
    "Student ID such as ST004. Optional for a teen (defaults to themselves) and for a parent with exactly one child. " +
    "A parent with several children, or a coach, must pass it, otherwise the call returns needs_clarification listing the IDs they can use.",
} as const;
