// src/tools/getRoadmap.ts
import { resolveStudent } from "../authz";
import { notFound } from "../errors";
import type { Store } from "../store";
import type { Roadmap, ToolDef } from "../types";
import { optStr } from "../validate";
import { STUDENT_ID_SCHEMA } from "./common";

const PENDING_RE = /'([^']+)'\s+is still pending/i;

/**
 * Progress logs written AFTER the roadmap's updated_at that say a milestone "is still pending"
 * contradict a roadmap that marks it done. We never pick a side: we report the conflict.
 * Returns milestone_id -> warning text.
 */
function conflicts(store: Store, rm: Roadmap): Map<string, string> {
  const out = new Map<string, string>();
  for (const log of store.progress.get(rm.student_id) ?? []) {
    if (log.date <= rm.updated_at) continue;
    const title = PENDING_RE.exec(log.text)?.[1]?.trim().toLowerCase();
    if (!title) continue;
    for (const goal of rm.goals) {
      for (const m of goal.milestones) {
        if (m.status === "done" && m.title.toLowerCase() === title) {
          out.set(
            m.milestone_id,
            `Possibly out of date: progress log ${log.logId} (${log.date}) says "${m.title}" is still pending, but this roadmap ` +
              `(last updated ${rm.updated_at}) marks it done. Confirm with the coach before telling the family it is complete.`,
          );
        }
      }
    }
  }
  return out;
}

export const getRoadmap: ToolDef = {
  name: "get_roadmap",
  description:
    "Get a student's roadmap: goals, each with milestones (title, status done | in_progress | not_started, due_date) and the date " +
    "the roadmap was last updated (updated_at). Use it for 'what is left on the roadmap', 'which milestones are done'. " +
    "Mention updated_at when it matters: the roadmap can be stale. If the result has `warnings` (and a `warning` on a milestone), " +
    "newer progress logs contradict the roadmap: tell the user about the conflict, do not decide which side is right. " +
    "Errors: not_found if the student has no roadmap yet (new students) - say none exists, never invent one; " +
    "forbidden if the student is not the caller's; needs_clarification if student_id is needed but missing.",
  input_schema: {
    type: "object",
    properties: { student_id: STUDENT_ID_SCHEMA },
    additionalProperties: false,
  },
  handler({ store, caller }, args) {
    const student = resolveStudent(store, caller, optStr(args, "student_id", 20));
    const rm = store.roadmaps.get(student.id);
    if (!rm) throw notFound("No roadmap has been created for this student yet.");
    const warn = conflicts(store, rm);
    const data = {
      student_id: rm.student_id,
      updated_at: rm.updated_at,
      goals: rm.goals.map((g) => ({
        goal_id: g.goal_id,
        title: g.title,
        milestones: g.milestones.map((m) => ({
          milestone_id: m.milestone_id,
          title: m.title,
          status: m.status,
          due_date: m.due_date,
          ...(warn.has(m.milestone_id) ? { warning: warn.get(m.milestone_id) } : {}),
        })),
      })),
    };
    return warn.size ? { ...data, warnings: [...warn.values()] } : data;
  },
};
