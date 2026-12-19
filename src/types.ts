// src/types.ts
import type { DateTime } from "luxon";
import type { Store } from "./store";

export type Role = "teen" | "parent" | "coach";
export const ROLES: readonly Role[] = ["teen", "parent", "coach"];

export type Args = Record<string, unknown>;

/** Only the fields the tools may ever need. Contact details are never loaded. */
export interface Student {
  id: string;
  name: string;
  grade: number;
  coachId: string;
  parentIds: string[];
  status: string;
}
export interface Parent {
  id: string;
  studentIds: string[];
}
export interface Coach {
  id: string;
  studentIds: string[];
}

export interface Milestone {
  milestone_id: string;
  title: string;
  status: string;
  due_date: string;
}
export interface Goal {
  goal_id: string;
  title: string;
  milestones: Milestone[];
}
export interface Roadmap {
  student_id: string;
  updated_at: string;
  goals: Goal[];
}

/** `internal_note` is deliberately absent: it is dropped by the loader and never stored. */
export interface Session {
  id: string;
  studentId: string;
  mentorId: string;
  mentorName: string;
  type: string;
  start: DateTime;
  durationMin: number;
  status: string; // stored status: scheduled | completed | cancelled
  summary: string | null;
}

export interface ProgressEntry {
  logId: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  text: string;
}

export interface Faq {
  id: string;
  question: string;
  answer: string;
  updatedAt: string;
  audience: "all" | "internal";
}

export interface Caller {
  role: Role;
  id: string;
}

export interface ToolContext {
  store: Store;
  caller: Caller;
}

export interface ToolDef {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
  handler: (ctx: ToolContext, args: Args) => unknown;
}

export type ActionType = "reschedule_session" | "escalate_to_coach" | "log_feedback";
export interface ActionEntry {
  type: ActionType;
  at: string;
  caller_id: string;
  role: Role;
  student_id: string;
  [key: string]: unknown;
}
