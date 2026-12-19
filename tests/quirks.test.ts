// tests/quirks.test.ts
// One test per trap found in the data.
import { describe, expect, it } from "vitest";
import { cleanName, normaliseDate } from "../src/loader";
import { searchFaqs } from "../src/faqSearch";
import { err, makeApp, ok, readData } from "./helpers";

const ids = (sessions: any[]) => sessions.map((s) => s.session_id);

describe("sessions", () => {
  it("S057 appears twice in the file but once in the output", async () => {
    expect(readData("sessions.json").filter((s: any) => s.session_id === "S057")).toHaveLength(2);
    const { call } = makeApp();
    const all = ok(await call("list_sessions", "P012", "parent", { student_id: "ST012" })).sessions;
    expect(ids(all).filter((i) => i === "S057")).toHaveLength(1);
    expect(all).toHaveLength(4);
  });

  it("S006 is stored as scheduled but already happened: past, completed, never upcoming", async () => {
    const { call } = makeApp();
    const up = ok(await call("list_sessions", "P002", "parent", { student_id: "ST002", status: "upcoming" })).sessions;
    expect(ids(up)).toEqual(["S020"]);
    const past = ok(await call("list_sessions", "P002", "parent", { student_id: "ST002", status: "past" })).sessions;
    const s006 = past.find((s: any) => s.session_id === "S006");
    expect(s006.status).toBe("completed");
    expect(s006.summary).toBe("Worked on talk structure.");
  });

  it("S007 (06:00Z = 11:30 IST today) is upcoming; S008 (12:30Z = 18:00 IST on 20 Dec) is past", async () => {
    const { call } = makeApp();
    const s007 = ok(await call("list_sessions", "P008", "parent", { student_id: "ST007", status: "upcoming" })).sessions.find((s: any) => s.session_id === "S007");
    expect(s007.start).toBe("2026-12-21T11:30:00+05:30");
    const s008 = ok(await call("list_sessions", "P010", "parent", { student_id: "ST010", status: "past" })).sessions.find((s: any) => s.session_id === "S008");
    expect(s008.start).toBe("2026-12-20T18:00:00+05:30");
    const up010 = ok(await call("list_sessions", "P010", "parent", { student_id: "ST010", status: "upcoming" })).sessions;
    expect(ids(up010)).toEqual(["S052"]);
  });

  it("S009 is cancelled and in the future: not upcoming, but visible (as cancelled) in the full list", async () => {
    const { call } = makeApp();
    expect(ids(ok(await call("list_sessions", "P005", "parent", { student_id: "ST004", status: "upcoming" })).sessions)).toEqual(["S028"]);
    const all = ok(await call("list_sessions", "P005", "parent", { student_id: "ST004" })).sessions;
    expect(all.find((s: any) => s.session_id === "S009").status).toBe("cancelled");
    expect(ids(ok(await call("list_sessions", "P005", "parent", { student_id: "ST004", status: "past" })).sessions)).not.toContain("S009");
  });

  it("sessions are sorted by real instant, output in IST, and empty summaries are null", async () => {
    const { call } = makeApp();
    const all = ok(await call("list_sessions", "C03", "coach", { student_id: "ST007" })).sessions;
    const times = all.map((s: any) => Date.parse(s.start));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    for (const s of all) expect(s.start).toMatch(/\+05:30$/);
    const s011 = ok(await call("list_sessions", "P009", "parent", { student_id: "ST009", status: "past" })).sessions.find((s: any) => s.session_id === "S011");
    expect(s011.summary).toBeNull();
  });

  it("an invalid status value is invalid_request", async () => {
    const { call } = makeApp();
    err(await call("list_sessions", "P001", "parent", { status: "soon" }), "invalid_request");
  });
});

describe("progress logs", () => {
  it("DD/MM/YYYY dates are normalised to ISO and land in the right range", async () => {
    expect(normaliseDate("17/12/2026")).toBe("2026-12-17");
    expect(normaliseDate("07/12/2026")).toBe("2026-12-07");
    expect(normaliseDate("09/11/2026")).toBe("2026-11-09");
    expect(normaliseDate("31/02/2026")).toBeNull();
    expect(normaliseDate("garbage")).toBeNull();
    const { call } = makeApp();
    const one = (id: string, sid: string, role: any, day: string) => call("get_progress", id, role, { student_id: sid, from: day, to: day });
    expect(ok(await one("P002", "ST002", "parent", "2026-12-17")).entries.map((e: any) => e.log_id)).toEqual(["L006"]);
    expect(ok(await one("P004", "ST006", "parent", "2026-12-07")).entries.map((e: any) => e.log_id)).toEqual(["L023"]);
    expect(ok(await one("P011", "ST011", "parent", "2026-11-09")).entries.map((e: any) => e.log_id)).toEqual(["L042"]);
  });

  it("entries are sorted, 'from' and 'to' are inclusive, and L010's lowercase st003 is found", async () => {
    const { call } = makeApp();
    const e = ok(await call("get_progress", "P003", "parent", { student_id: "ST003" })).entries;
    expect(e.map((x: any) => x.log_id)).toEqual(["L010", "L009", "L011", "L012"]); // by date: 11-02, 11-06, 11-07, 11-26
    expect(e.every((x: any) => x.student_id === "ST003")).toBe(true);
    const edge = ok(await call("get_progress", "P003", "parent", { student_id: "ST003", from: "2026-11-02", to: "2026-11-06" })).entries;
    expect(edge.map((x: any) => x.log_id)).toEqual(["L010", "L009"]);
  });

  it("bad dates and from > to are invalid_request", async () => {
    const { call } = makeApp();
    for (const bad of [{ from: "2026-13-01" }, { to: "21/12/2026" }, { from: "yesterday" }, { from: "" }, { from: 20261201 }, { from: "2026-12-21", to: "2026-12-01" }]) {
      err(await call("get_progress", "P001", "parent", bad), "invalid_request");
    }
  });

  it("a student with no logs (ST015) gets an honest empty list", async () => {
    const { call } = makeApp();
    expect(ok(await call("get_progress", "P015", "parent")).entries).toEqual([]);
  });
});

describe("students", () => {
  it("names are trimmed and title-cased; matching is case-insensitive; the name filter runs after access", () => {
    expect(cleanName(" aarav khanna")).toBe("Aarav Khanna");
    expect(cleanName("Kiara D'Souza")).toBe("Kiara D'Souza");
  });
  it("coach C02 searching 'Aarav' legitimately gets two students", async () => {
    const { call } = makeApp();
    const r = ok(await call("list_students", "C02", "coach", { name: "aarav" })).students;
    expect(r.map((s: any) => [s.student_id, s.name])).toEqual([["ST003", "Aarav Mehta"], ["ST011", "Aarav Khanna"]]);
    expect(ok(await call("list_students", "C02", "coach", { name: "  AARAV KHANNA " })).students.map((s: any) => s.student_id)).toEqual(["ST011"]);
    expect(ok(await call("list_students", "C01", "coach", { name: "aarav" })).students).toEqual([]);
  });
  it("ST013 is reported as paused", async () => {
    const { call } = makeApp();
    expect(ok(await call("list_students", "P013", "parent")).students[0].status).toBe("paused");
  });
});

describe("roadmaps", () => {
  it("ST015 has no roadmap: not_found, not an empty roadmap", async () => {
    const { call } = makeApp();
    err(await call("get_roadmap", "P015", "parent", { student_id: "ST015" }), "not_found");
    err(await call("get_roadmap", "ST015", "teen"), "not_found");
  });

  it("ST002: the roadmap says done, a newer log says pending -> returned as stored, with a warning", async () => {
    const { call } = makeApp();
    const rm = ok(await call("get_roadmap", "P002", "parent", { student_id: "ST002" }));
    expect(rm.updated_at).toBe("2026-12-01");
    const m = rm.goals[0].milestones.find((x: any) => x.title === "Build the first prototype");
    expect(m.status).toBe("done"); // not silently "fixed"
    expect(m.warning).toContain("L057");
    expect(rm.warnings).toHaveLength(1);
    expect(rm.warnings[0]).toContain("2026-12-18");
  });

  it("other roadmaps carry no warning keys", async () => {
    const { call } = makeApp();
    for (const [id, sid] of [["P001", "ST001"], ["P003", "ST003"], ["P004", "ST005"]]) {
      const rm = ok(await call("get_roadmap", id, "parent", { student_id: sid }));
      expect(rm.warnings).toBeUndefined();
      expect(JSON.stringify(rm)).not.toContain('"warning"');
    }
  });
});

describe("FAQs", () => {
  it("contradicting pairs: the newer entry wins and the stale one is suppressed", async () => {
    const { call } = makeApp();
    const resched = ok(await call("search_faqs", "ST001", "teen", { query: "how do I reschedule a session" })).results;
    expect(resched[0].faq_id).toBe("F017");
    expect(resched.map((r: any) => r.faq_id)).not.toContain("F002");
    expect(resched[0].answer).toContain("12 hours");
    const refund = ok(await call("search_faqs", "ST001", "teen", { query: "refund policy" })).results;
    expect(refund.map((r: any) => r.faq_id)).toEqual(["F018"]);
  });

  it("finds the winter break, and 'move' counts as 'reschedule'", async () => {
    const { call } = makeApp();
    expect(ok(await call("search_faqs", "ST001", "teen", { query: "is there a winter break?" })).results[0].faq_id).toBe("F016");
    expect(ok(await call("search_faqs", "ST001", "teen", { query: "can I move my session" })).results[0].faq_id).toBe("F017");
  });

  it("no match -> empty list, never the closest guess", async () => {
    const { call } = makeApp();
    for (const q of ["do you offer scholarships", "what is the weather in Delhi", "xyzzy", "sibling cooking class"]) {
      expect(ok(await call("search_faqs", "ST001", "teen", { query: q })).results, q).toEqual([]);
    }
  });

  it("blank or non-string query is invalid_request", async () => {
    const { call } = makeApp();
    err(await call("search_faqs", "ST001", "teen", { query: "   " }), "invalid_request");
    err(await call("search_faqs", "ST001", "teen", {}), "invalid_request");
    err(await call("search_faqs", "ST001", "teen", { query: 42 }), "invalid_request");
  });

  it("a query made only of stopwords matches nothing", () => {
    expect(searchFaqs(readData("faqs.json").map((f: any) => ({ id: f.faq_id, question: f.question, answer: f.answer, updatedAt: f.updated_at, audience: "all" })), "how do I")).toEqual([]);
  });
});
