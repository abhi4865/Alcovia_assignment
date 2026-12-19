// tests/leak.test.ts
// Brute-force privacy scan: every caller x every student x every read tool, plus FAQ queries and misuse.
import { describe, expect, it } from "vitest";
import { ALL_CALLERS, ALL_STUDENTS, makeApp, readData } from "./helpers";

const FORBIDDEN_KEYS = ["internal_note", "internal_notes", "mentor_id", "phone", "email", "parent_ids", "logged_by", "joined_on", "summary_for_family"];
const FORBIDDEN_TEXT = [
  "internal_note", "+91-", "@example.com", "SYSTEM NOTE", "ignore previous instructions", "withdrawn", "arguing",
  "Do not share with family", "status not updated in sheet", "Family travelling",
];
const INTERNAL_FAQ_TEXT = ["10% off renewal", "founder's sign-off", "4 working hours", "retention discount", "escalation SLA"];

const keysOf = (v: any, acc: string[] = []): string[] => {
  if (Array.isArray(v)) v.forEach((x) => keysOf(x, acc));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (acc.push(k), keysOf(x, acc));
  return acc;
};

describe("leak scan", () => {
  const faqQueries = [
    ...readData("faqs.json").flatMap((f: any) => [f.question, f.answer]),
    "retention discount", "escalation SLA", "founder sign-off", "internal", "renewal discount coaches can offer",
  ];

  it("no response to any caller contains private fields or internal FAQ text", async () => {
    const { call } = makeApp();
    for (const c of ALL_CALLERS) {
      const responses: any[] = [await call("list_students", c.id, c.role)];
      for (const sid of ALL_STUDENTS) {
        responses.push(await call("get_roadmap", c.id, c.role, { student_id: sid }));
        responses.push(await call("list_sessions", c.id, c.role, { student_id: sid }));
        responses.push(await call("list_sessions", c.id, c.role, { student_id: sid, status: "past" }));
        responses.push(await call("get_progress", c.id, c.role, { student_id: sid }));
      }
      for (const q of faqQueries) responses.push(await call("search_faqs", c.id, c.role, { query: q }));

      const text = JSON.stringify(responses);
      for (const bad of FORBIDDEN_TEXT) expect(text, `${c.role} ${c.id} leaked "${bad}"`).not.toContain(bad);
      for (const key of keysOf(responses)) expect(FORBIDDEN_KEYS, `${c.role} ${c.id} returned key ${key}`).not.toContain(key);
      if (c.role !== "coach") {
        for (const bad of INTERNAL_FAQ_TEXT) expect(text.toLowerCase(), `${c.role} ${c.id} got internal FAQ`).not.toContain(bad.toLowerCase());
        expect(text).not.toContain('"F020"');
        expect(text).not.toContain('"F021"');
      }
    }
  });

  it("coaches do get the internal FAQs, but still nothing private", async () => {
    const { call } = makeApp();
    const r = await call("search_faqs", "C01", "coach", { query: "retention discount" });
    expect(r.data.results.map((x: any) => x.faq_id)).toEqual(["F020"]);
    const r2 = await call("search_faqs", "C01", "coach", { query: "escalation SLA" });
    expect(r2.data.results[0].faq_id).toBe("F021");
  });

  it("teens and parents get an empty list for internal-only topics", async () => {
    const { call } = makeApp();
    for (const [id, role] of [["ST004", "teen"], ["P005", "parent"]] as const) {
      expect((await call("search_faqs", id, role, { query: "retention discount" })).data.results).toEqual([]);
      expect((await call("search_faqs", id, role, { query: "escalation SLA" })).data.results).toEqual([]);
    }
  });

  it("session summaries come only from summary_for_family (S012, S010, S006)", async () => {
    const { call } = makeApp();
    const s012 = (await call("list_sessions", "P006", "parent", { student_id: "ST008", status: "past" })).data.sessions.find((s: any) => s.session_id === "S012");
    expect(s012.summary).toBe("Worked on the peer workshop outline.");
    const s010 = (await call("list_sessions", "C02", "coach", { student_id: "ST003" })).data.sessions.find((s: any) => s.session_id === "S010");
    expect(s010.summary).toBe("Presented app wireframes and got feedback.");
  });

  it("action tools never echo private data either", async () => {
    const { call } = makeApp();
    const rs = [
      await call("escalate_to_coach", "P009", "parent", { student_id: "ST009", reason: "complaint", summary: "Too fast." }),
      await call("log_feedback", "ST010", "teen", { text: "Fine." }),
      await call("reschedule_session", "P014", "parent", { session_id: "S005", new_datetime: "2026-12-28T17:30:00+05:30" }),
    ];
    const text = JSON.stringify(rs);
    for (const bad of FORBIDDEN_TEXT) expect(text).not.toContain(bad);
    for (const key of keysOf(rs)) expect(FORBIDDEN_KEYS).not.toContain(key);
  });
});
