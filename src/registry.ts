// src/registry.ts
// Single source of truth for the tools: GET /tools and the dispatcher both read from here.
import type { ToolDef } from "./types";
import { escalateToCoach } from "./tools/escalateToCoach";
import { getProgress } from "./tools/getProgress";
import { getRoadmap } from "./tools/getRoadmap";
import { listSessions } from "./tools/listSessions";
import { listStudents } from "./tools/listStudents";
import { logFeedback } from "./tools/logFeedback";
import { rescheduleSession } from "./tools/rescheduleSession";
import { searchFaqs } from "./tools/searchFaqs";

export const TOOLS: ToolDef[] = [
  listStudents,
  getRoadmap,
  listSessions,
  getProgress,
  searchFaqs,
  rescheduleSession,
  escalateToCoach,
  logFeedback,
];

const byName = new Map(TOOLS.map((t) => [t.name, t]));
export const findTool = (name: string): ToolDef | undefined => byName.get(name);

/** What GET /tools returns: what a model needs to pick and call a tool, nothing about the handlers. */
export const toolManifest = () => TOOLS.map(({ name, description, input_schema }) => ({ name, description, input_schema }));
