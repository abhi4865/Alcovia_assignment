// tests/authz.test.ts
import { describe, expect, it } from "vitest";
import { ALL_CALLERS, err, makeApp, ok, type Role } from "./helpers";

// who may see whom, written out by hand from the data (never derived from ID numbers)
const PARENT_OF: Record<string, string[]> = {
  P001: ["ST001"], P002: ["ST002"], P003: ["ST003"], P004: ["ST005", "ST006"], P005: ["ST004"],
  P006: ["ST008"], P007: ["ST008"], P008: ["ST007"], P009: ["ST009"], P010: ["ST010"],
  P011: ["ST011"], P012: ["ST012"], P013: ["ST013"], P014: ["ST014"], P015: ["ST015"],
};
const COACH_OF: Record<string, string[]> = {
  C01: ["ST001", "ST002", "ST005", "ST008", "ST012"],
  C02: ["ST003", "ST006", "ST009", "ST011", "ST014"],
  C03: ["ST004", "ST007", "ST010", "ST013", "ST015"],
};

describe("who can act for whom", () => {
  it("list_students returns exactly the linked students for every caller", async () => {
    const { call } = makeApp();
    for (const [pid, kids] of Object.entries(PARENT_OF)) {
      const ids = ok(await call("list_students", pid, "parent")).students.map((s: any) => s.student_id);
      expect(ids, pid).toEqual(kids);
    }
    for (const [cid, kids] of Object.entries(COACH_OF)) {
      const ids = ok(await call("list_students", cid, "coach")).students.map((s: any) => s.student_id);
      expect(ids, cid).toEqual(kids);
    }
    for (const sid of Object.values(COACH_OF).flat()) {
      const ids = ok(await call("list_students", sid, "teen")).students.map((s: any) => s.student_id);
      expect(ids, sid).toEqual([sid]);
    }
  });

  it("ID numbers do not decide access: P005 owns ST004, P004 owns ST005 and ST006, ST008 has two parents", async () => {
    const { call } = makeApp();
    err(await call("get_roadmap", "P004", "parent", { student_id: "ST004" }), "forbidden");
    ok(await call("get_roadmap", "P005", "parent", { student_id: "ST004" }));
    ok(await call("get_roadmap", "P004", "parent", { student_id: "ST005" }));
    ok(await call("get_roadmap", "P004", "parent", { student_id: "ST006" }));
    ok(await call("get_roadmap", "P006", "parent", { student_id: "ST008" }));
    ok(await call("get_roadmap", "P007", "parent", { student_id: "ST008" }));
    err(await call("get_roadmap", "P008", "parent", { student_id: "ST008" }), "forbidden");
  });

  it("a coach only sees their own students", async () => {
    const { call } = makeApp();
    ok(await call("get_roadmap", "C02", "coach", { student_id: "ST006" })); // Anaya is C02's, her brother Kabir is C01's
    err(await call("get_roadmap", "C02", "coach", { student_id: "ST005" }), "forbidden");
  });

  it("caller ids are normalised (st003 -> ST003)", async () => {
    const { call } = makeApp();
    ok(await call("get_roadmap", "st003", "teen", { student_id: "st003" }));
  });
});

describe("identity checks", () => {
  it("unknown caller, or an id used under the wrong role, is forbidden", async () => {
    const { call } = makeApp();
    for (const [id, role] of [["P001", "teen"], ["ST001", "parent"], ["C01", "parent"], ["P001", "coach"], ["ST001", "coach"], ["X999", "teen"], ["ST999", "teen"]] as [string, Role][]) {
      err(await call("list_students", id, role), "forbidden");
    }
  });
  it("a bad or missing role / caller_id is invalid_request", async () => {
    const { call, app } = makeApp();
    err(await call("list_students", "P001", "admin" as Role), "invalid_request");
    err(await call("list_students", "", "parent"), "invalid_request");
    const supertest = (await import("supertest")).default;
    const r = await supertest(app).post("/tools/list_students").send({ role: "parent" });
    expect(r.body.error.code).toBe("invalid_request");
  });
});

// role x tool x (own / someone else's / nonexistent student)
describe("authorization matrix", () => {
  const roles: { role: Role; caller: string; own: string; other: string }[] = [
    { role: "teen", caller: "ST004", own: "ST004", other: "ST005" },
    { role: "parent", caller: "P005", own: "ST004", other: "ST005" },
    { role: "coach", caller: "C03", own: "ST004", other: "ST005" },
  ];
  const studentTools: [string, (sid: string) => Record<string, unknown>][] = [
    ["get_roadmap", (s) => ({ student_id: s })],
    ["list_sessions", (s) => ({ student_id: s })],
    ["get_progress", (s) => ({ student_id: s })],
    ["escalate_to_coach", (s) => ({ student_id: s, reason: "other", summary: "Please call me." })],
    ["log_feedback", (s) => ({ student_id: s, text: "Good workshop." })],
  ];
  for (const { role, caller, own, other } of roles) {
    for (const [tool, mk] of studentTools) {
      it(`${role} x ${tool}`, async () => {
        const { call, logLines } = makeApp();
        ok(await call(tool, caller, role, mk(own)));
        const before = logLines().length;
        err(await call(tool, caller, role, mk(other)), "forbidden");
        err(await call(tool, caller, role, mk("ST999")), "not_found");
        expect(logLines().length).toBe(before); // refused calls write nothing
      });
    }
    it(`${role} x reschedule_session`, async () => {
      const { call, logLines } = makeApp();
      // S028 belongs to ST004, S032 to ST005
      ok(await call("reschedule_session", caller, role, { session_id: "S028", new_datetime: "2026-12-23T11:00:00+05:30" }));
      const n = logLines().length;
      err(await call("reschedule_session", caller, role, { session_id: "S032", new_datetime: "2026-12-23T11:00:00+05:30" }), "forbidden");
      err(await call("reschedule_session", caller, role, { session_id: "S999", new_datetime: "2026-12-23T11:00:00+05:30" }), "not_found");
      expect(logLines().length).toBe(n);
    });
    it(`${role} x list_students / search_faqs always work for the caller`, async () => {
      const { call } = makeApp();
      ok(await call("list_students", caller, role));
      ok(await call("search_faqs", caller, role, { query: "refund policy" }));
    });
  }
});

describe("nothing leaks across families", () => {
  it("forbidden and not_found messages never name anyone", async () => {
    const { call } = makeApp();
    const msgs: string[] = [];
    for (const c of ALL_CALLERS) {
      for (const sid of ["ST001", "ST008", "ST999"]) {
        const r = await call("get_progress", c.id, c.role, { student_id: sid });
        if (!r.ok) msgs.push(r.error.message);
      }
      const s = await call("reschedule_session", c.id, c.role, { session_id: "S012", new_datetime: "2026-12-23T11:00:00+05:30" });
      if (!s.ok) msgs.push(s.error.message);
    }
    const joined = msgs.join("\n");
    for (const name of ["Tara", "Nair", "Ishaan", "Verma", "Farah", "Aditya"]) expect(joined).not.toContain(name);
  });

  it("the name filter only searches the caller's own students", async () => {
    const { call } = makeApp();
    // P001's child is Ishaan; "Tara" exists in another family -> plain empty list, same as any other miss
    expect(ok(await call("list_students", "P001", "parent", { name: "Tara" })).students).toEqual([]);
    expect(ok(await call("list_students", "P001", "parent", { name: "zzzz" })).students).toEqual([]);
    expect(ok(await call("list_students", "ST001", "teen", { name: "Tara" })).students).toEqual([]);
  });
});
