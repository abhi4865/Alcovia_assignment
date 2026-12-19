// src/loader.ts
// The ONLY place that touches raw JSON. Runs at startup and on /reset; tools never see raw data.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DateTime } from "luxon";
import { DISPLAY_ZONE, parseInstant } from "./clock";
import type { Coach, Faq, Parent, ProgressEntry, Roadmap, Session, Student } from "./types";

export interface Dataset {
  now: DateTime;
  students: Map<string, Student>;
  parents: Map<string, Parent>;
  coaches: Map<string, Coach>;
  roadmaps: Map<string, Roadmap>;
  progress: Map<string, ProgressEntry[]>;
  faqs: Faq[];
  sessions: Session[];
  warnings: string[]; // rows we had to drop, for the operator
}

type Raw = Record<string, any>;
const readJson = (dir: string, file: string): Raw[] => JSON.parse(readFileSync(join(dir, file), "utf8"));
const normId = (s: unknown): string => String(s ?? "").trim().toUpperCase();

/** " aarav khanna" -> "Aarav Khanna". Only first letters of words are touched, so "D'Souza" survives. */
export function cleanName(name: string): string {
  return name
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(^|\s)(\p{L})/gu, (_m, sp: string, ch: string) => sp + ch.toUpperCase());
}

/** ISO stays; DD/MM/YYYY becomes ISO (DD/MM is proven by 17/12/2026). Anything else -> null. */
export function normaliseDate(raw: string): string | null {
  const s = String(raw ?? "").trim();
  let iso: string | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) iso = s;
  else {
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
    if (m) iso = `${m[3]}-${m[2]}-${m[1]}`;
  }
  return iso && DateTime.fromISO(iso, { zone: "utc" }).isValid ? iso : null;
}

const normQuestion = (q: string) => q.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export function loadDataset(dir: string): Dataset {
  const warnings: string[] = [];

  const metaRaw = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8"));
  const now = parseInstant(String(metaRaw.now));
  if (!now) throw new Error("meta.json: 'now' is not a valid ISO timestamp");

  const students = new Map<string, Student>();
  for (const r of readJson(dir, "students.json")) {
    const id = normId(r.student_id);
    students.set(id, {
      id,
      name: cleanName(String(r.name ?? "")),
      grade: Number(r.grade),
      coachId: normId(r.coach_id),
      parentIds: (r.parent_ids ?? []).map(normId),
      status: String(r.status ?? "active"),
    });
  }

  const parents = new Map<string, Parent>();
  for (const r of readJson(dir, "parents.json")) {
    const id = normId(r.parent_id);
    parents.set(id, { id, studentIds: (r.student_ids ?? []).map(normId) });
  }

  const coaches = new Map<string, Coach>();
  for (const r of readJson(dir, "coaches.json")) {
    const id = normId(r.coach_id);
    coaches.set(id, { id, studentIds: (r.student_ids ?? []).map(normId) });
  }

  const roadmaps = new Map<string, Roadmap>();
  for (const r of readJson(dir, "roadmaps.json")) {
    const sid = normId(r.student_id);
    roadmaps.set(sid, {
      student_id: sid,
      updated_at: String(r.updated_at),
      goals: (r.goals ?? []).map((g: Raw) => ({
        goal_id: g.goal_id,
        title: g.title,
        milestones: (g.milestones ?? []).map((m: Raw) => ({
          milestone_id: m.milestone_id,
          title: m.title,
          status: m.status,
          due_date: m.due_date,
        })),
      })),
    });
  }

  // Sessions: dedupe by session_id (first wins). `internal_note` is dropped here and never stored.
  const sessions: Session[] = [];
  const seen = new Set<string>();
  for (const r of readJson(dir, "sessions.json")) {
    const id = normId(r.session_id);
    if (seen.has(id)) continue;
    seen.add(id);
    const start = parseInstant(String(r.start));
    if (!start) {
      warnings.push(`session ${id}: unparseable start, dropped`);
      continue;
    }
    const summary = typeof r.summary_for_family === "string" ? r.summary_for_family.trim() : "";
    sessions.push({
      id,
      studentId: normId(r.student_id),
      mentorId: normId(r.mentor_id),
      mentorName: String(r.mentor_name ?? ""),
      type: String(r.type ?? ""),
      start: start.setZone(DISPLAY_ZONE),
      durationMin: Number(r.duration_min),
      status: String(r.status),
      summary: summary === "" ? null : summary,
    });
  }

  // Progress logs: upper-case ids, ISO dates, sorted by date then log id. `logged_by` is dropped.
  const progress = new Map<string, ProgressEntry[]>();
  for (const r of readJson(dir, "progress_logs.json")) {
    const date = normaliseDate(r.date);
    if (!date) {
      warnings.push(`log ${r.log_id}: unparseable date '${r.date}', dropped`);
      continue;
    }
    const studentId = normId(r.student_id);
    const list = progress.get(studentId) ?? [];
    list.push({ logId: String(r.log_id), studentId, date, text: String(r.text ?? "") });
    progress.set(studentId, list);
  }
  for (const list of progress.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date) || a.logId.localeCompare(b.logId));
  }

  // FAQs: when two entries ask the same question, only the newest updated_at survives.
  // Unknown audience values fail closed (treated as internal).
  const newest = new Map<string, Faq>();
  for (const r of readJson(dir, "faqs.json")) {
    const faq: Faq = {
      id: String(r.faq_id),
      question: String(r.question),
      answer: String(r.answer),
      updatedAt: String(r.updated_at),
      audience: r.audience === "all" ? "all" : "internal",
    };
    const key = normQuestion(faq.question);
    const prev = newest.get(key);
    if (!prev || faq.updatedAt > prev.updatedAt) newest.set(key, faq);
  }

  return { now, students, parents, coaches, roadmaps, progress, faqs: [...newest.values()], sessions, warnings };
}
