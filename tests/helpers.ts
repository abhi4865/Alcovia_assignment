// tests/helpers.ts
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { expect } from "vitest";
import { createApp } from "../src/app";

export const DATA_DIR = join(__dirname, "..", "data");
export const readData = (file: string) => JSON.parse(readFileSync(join(DATA_DIR, file), "utf8"));

export type Role = "teen" | "parent" | "coach";

/** Fresh app with its own state and its own temp log file. */
export function makeApp() {
  const logPath = join(mkdtempSync(join(tmpdir(), "alcovia-")), "actions_log.jsonl");
  const { app, store } = createApp({ dataDir: DATA_DIR, logPath });
  const call = async (tool: string, caller_id: string, role: Role, args: Record<string, unknown> = {}) =>
    (await request(app).post(`/tools/${tool}`).send({ caller_id, role, args })).body;
  const logLines = (): any[] =>
    readFileSync(logPath, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  return { app, store, call, logPath, logLines };
}

export const ok = (r: any) => {
  expect(r.ok, JSON.stringify(r)).toBe(true);
  return r.data;
};
export const err = (r: any, code: string) => {
  expect(r.ok, JSON.stringify(r)).toBe(false);
  expect(r.error.code).toBe(code);
  return r.error.message as string;
};

// Every identity in the dataset, derived from the data files (not hard-coded).
export const ALL_STUDENTS: string[] = readData("students.json").map((s: any) => s.student_id);
export const ALL_PARENTS: string[] = readData("parents.json").map((p: any) => p.parent_id);
export const ALL_COACHES: string[] = readData("coaches.json").map((c: any) => c.coach_id);
export const ALL_CALLERS: { id: string; role: Role }[] = [
  ...ALL_STUDENTS.map((id) => ({ id, role: "teen" as Role })),
  ...ALL_PARENTS.map((id) => ({ id, role: "parent" as Role })),
  ...ALL_COACHES.map((id) => ({ id, role: "coach" as Role })),
];
