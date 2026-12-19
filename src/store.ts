// src/store.ts
// In-memory copy of the cleaned data plus the mutable action state. reset() restores everything.
import { appendFileSync, writeFileSync } from "node:fs";
import type { DateTime } from "luxon";
import { loadDataset, type Dataset } from "./loader";
import type { ActionEntry, ActionType, Coach, Faq, Parent, ProgressEntry, Roadmap, Session, Student } from "./types";

export class Store implements Dataset {
  now!: DateTime;
  students!: Map<string, Student>;
  parents!: Map<string, Parent>;
  coaches!: Map<string, Coach>;
  roadmaps!: Map<string, Roadmap>;
  progress!: Map<string, ProgressEntry[]>;
  faqs!: Faq[];
  sessions!: Session[];
  warnings!: string[];

  actions: ActionEntry[] = [];
  private counters = { task: 0, feedback: 0 };

  constructor(
    private readonly dataDir: string,
    private readonly logPath: string,
  ) {
    this.reset();
  }

  /** Reload the original data from disk, zero the counters, clear the action history and truncate the log file. */
  reset(): void {
    Object.assign(this, loadDataset(this.dataDir));
    this.actions = [];
    this.counters = { task: 0, feedback: 0 };
    writeFileSync(this.logPath, "");
  }

  /** Record a successful action: in memory (for policy counts) and as one JSON line in the log file. */
  appendAction(entry: ActionEntry): void {
    this.actions.push(entry);
    appendFileSync(this.logPath, JSON.stringify(entry) + "\n");
  }

  nextId(kind: "task" | "feedback"): string {
    this.counters[kind] += 1;
    const n = String(this.counters[kind]).padStart(4, "0");
    return kind === "task" ? `T-${n}` : `FB-${n}`;
  }

  /** How many successful actions of `type` were logged for a student in a calendar month (YYYY-MM, IST). */
  countActions(type: ActionType, studentId: string, monthKey: string): number {
    return this.actions.filter((a) => a.type === type && a.student_id === studentId && a.at.slice(0, 7) === monthKey)
      .length;
  }
}
