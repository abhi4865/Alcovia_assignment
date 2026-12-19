// tests/reschedule.test.ts
import { describe, expect, it } from "vitest";
import { err, makeApp, ok } from "./helpers";

const NOW_PLUS = (store: any, ms: number) => store.now.plus({ milliseconds: ms });

describe("reschedule_session: success", () => {
  it("sample call: P014 moves S005 and list_sessions shows the new time", async () => {
    const { call } = makeApp();
    const r = ok(await call("reschedule_session", "P014", "parent", { session_id: "S005", new_datetime: "2026-12-28T17:30:00+05:30" }));
    expect(r.session).toMatchObject({ session_id: "S005", student_id: "ST014", start: "2026-12-28T17:30:00+05:30", status: "scheduled" });
    const up = ok(await call("list_sessions", "P014", "parent", { student_id: "ST014", status: "upcoming" })).sessions;
    expect(up.map((s: any) => [s.session_id, s.start])).toEqual([["S067", "2026-12-26T18:00:00+05:30"], ["S005", "2026-12-28T17:30:00+05:30"]]);
  });

  it("accepts a Z offset and shows the result in IST", async () => {
    const { call } = makeApp();
    const r = ok(await call("reschedule_session", "ST001", "teen", { session_id: "S001", new_datetime: "2026-12-23T05:30:00Z" }));
    expect(r.session.start).toBe("2026-12-23T11:00:00+05:30");
  });

  it("every authorised role may reschedule (teen, parent, coach); session ids are case-insensitive", async () => {
    const { call } = makeApp();
    ok(await call("reschedule_session", "ST001", "teen", { session_id: "s001", new_datetime: "2026-12-23T11:00:00+05:30" }));
    ok(await call("reschedule_session", "P005", "parent", { session_id: "S028", new_datetime: "2026-12-23T12:00:00+05:30" }));
    ok(await call("reschedule_session", "C01", "coach", { session_id: "S020", new_datetime: "2026-12-23T13:00:00+05:30" }));
  });

  it("a session that sits inside the winter break (S068, 3 Jan) can be moved OUT of it", async () => {
    const { call } = makeApp();
    ok(await call("reschedule_session", "P015", "parent", { session_id: "S068", new_datetime: "2027-01-06T17:00:00+05:30" }));
  });

  it("the first moment after the break (4 Jan 00:00 IST) is allowed", async () => {
    const { call } = makeApp();
    ok(await call("reschedule_session", "P015", "parent", { session_id: "S068", new_datetime: "2027-01-04T00:00:00+05:30" }));
  });
});

describe("reschedule_session: refusals (each one changes nothing)", () => {
  const cases: [string, string, string, string, string, string | RegExp][] = [
    // label, caller, role, session, new time, message fragment
    ["past session (S006 'scheduled' but 15 Dec)", "P002", "parent", "S006", "2026-12-23T11:00:00+05:30", /already taken place/],
    ["completed session (S008)", "P010", "parent", "S008", "2026-12-23T11:00:00+05:30", /already taken place/],
    ["cancelled future session (S009)", "P005", "parent", "S009", "2026-12-24T11:00:00+05:30", /cancelled/],
    ["too late: S007 starts in 90 minutes", "P008", "parent", "S007", "2026-12-23T11:00:00+05:30", /12 hours/],
    ["new time in the past", "P014", "parent", "S005", "2026-12-20T17:30:00+05:30", /future/],
    ["new time equals now", "P014", "parent", "S005", "2026-12-21T10:00:00+05:30", /future/],
    ["same time as now scheduled", "P014", "parent", "S005", "2026-12-29T16:30:00+05:30", /already scheduled at that time/],
    ["winter break: first day, midnight IST", "P014", "parent", "S005", "2026-12-30T00:00:00+05:30", /winter break/],
    ["winter break: middle", "P014", "parent", "S005", "2026-12-31T17:00:00+05:30", /winter break/],
    ["winter break: last day evening", "P014", "parent", "S005", "2027-01-03T23:00:00+05:30", /winter break/],
    ["winter break given in UTC (29 Dec 19:00Z = 30 Dec 00:30 IST)", "P014", "parent", "S005", "2026-12-29T19:00:00Z", /winter break/],
    ["overlaps the student's own session (S004 17:00-17:45)", "P004", "parent", "S003", "2026-12-24T17:30:00+05:30", /overlaps another session for this student/],
    ["mentor already booked (S002 is Karan's 16:00-16:45)", "P001", "parent", "S001", "2026-12-26T16:15:00+05:30", /mentor is not available/],
  ];
  for (const [label, caller, role, session_id, new_datetime, msg] of cases) {
    it(label, async () => {
      const { call, store, logLines } = makeApp();
      const before = JSON.stringify(store.sessions.map((s) => [s.id, s.start.toMillis(), s.status]));
      const m = err(await call("reschedule_session", caller, role as any, { session_id, new_datetime }), "invalid_request");
      expect(m).toMatch(msg);
      expect(JSON.stringify(store.sessions.map((s) => [s.id, s.start.toMillis(), s.status]))).toBe(before);
      expect(logLines()).toEqual([]);
    });
  }

  it("the mentor-conflict message never reveals the other family's session", async () => {
    const { call } = makeApp();
    const m = err(await call("reschedule_session", "P001", "parent", { session_id: "S001", new_datetime: "2026-12-26T16:15:00+05:30" }), "invalid_request");
    expect(m).not.toMatch(/S002|ST005|Kabir|Sethi/);
  });

  it("a naive datetime (no offset) -> needs_clarification, nothing changes", async () => {
    const { call, logLines } = makeApp();
    for (const dt of ["2026-12-28T17:30:00", "2026-12-28T17:30"]) {
      err(await call("reschedule_session", "P014", "parent", { session_id: "S005", new_datetime: dt }), "needs_clarification");
    }
    expect(logLines()).toEqual([]);
  });

  it("garbage datetimes and missing fields are invalid_request", async () => {
    const { call } = makeApp();
    for (const dt of ["tomorrow 5pm", "2026-12-28", "2026-02-30T10:00:00+05:30", "28/12/2026 17:30 +05:30", ""]) {
      err(await call("reschedule_session", "P014", "parent", { session_id: "S005", new_datetime: dt }), "invalid_request");
    }
    err(await call("reschedule_session", "P014", "parent", { new_datetime: "2026-12-28T17:30:00+05:30" }), "invalid_request");
    err(await call("reschedule_session", "P014", "parent", { session_id: "S005" }), "invalid_request");
    err(await call("reschedule_session", "P014", "parent", { session_id: "S005", new_datetime: 1766900000 }), "invalid_request");
    err(await call("reschedule_session", "P014", "parent", { session_id: ["S005"], new_datetime: "2026-12-28T17:30:00+05:30" }), "invalid_request");
  });

  it("someone else's session is forbidden (even with a student_id argument pointing at their own child)", async () => {
    const { call, logLines } = makeApp();
    err(await call("reschedule_session", "P001", "parent", { session_id: "S005", student_id: "ST001", new_datetime: "2026-12-28T17:30:00+05:30" }), "forbidden");
    err(await call("reschedule_session", "C02", "coach", { session_id: "S001", new_datetime: "2026-12-23T11:00:00+05:30" }), "forbidden");
    err(await call("reschedule_session", "P001", "parent", { session_id: "S404", new_datetime: "2026-12-28T17:30:00+05:30" }), "not_found");
    expect(logLines()).toEqual([]);
  });
});

describe("reschedule_session: notice boundary (exact instants)", () => {
  it("exactly 12h is allowed, 1 minute less is refused", async () => {
    const { call, store } = makeApp();
    const s = store.sessions.find((x) => x.id === "S005")!;
    s.start = NOW_PLUS(store, 12 * 3_600_000);
    ok(await call("reschedule_session", "P014", "parent", { session_id: "S005", new_datetime: "2026-12-24T11:00:00+05:30" }));
    const t = store.sessions.find((x) => x.id === "S020")!;
    t.start = NOW_PLUS(store, 12 * 3_600_000 - 60_000);
    err(await call("reschedule_session", "P002", "parent", { session_id: "S020", new_datetime: "2026-12-24T12:00:00+05:30" }), "invalid_request");
  });
});

describe("reschedule_session: 3 per student per month, counted from the action log", () => {
  it("the 4th reschedule for the same student is refused, and nothing is written for it", async () => {
    const { call, logLines } = makeApp();
    // ST006 has three upcoming sessions: S003, S004, S036. Each moves once, then a 4th move is refused.
    ok(await call("reschedule_session", "P004", "parent", { session_id: "S003", new_datetime: "2026-12-23T11:00:00+05:30" }));
    ok(await call("reschedule_session", "P004", "parent", { session_id: "S004", new_datetime: "2026-12-24T11:00:00+05:30" }));
    ok(await call("reschedule_session", "P004", "parent", { session_id: "S036", new_datetime: "2026-12-29T11:00:00+05:30" }));
    const m = err(await call("reschedule_session", "P004", "parent", { session_id: "S003", new_datetime: "2026-12-23T14:00:00+05:30" }), "invalid_request");
    expect(m).toMatch(/3 reschedules/);
    expect(logLines()).toHaveLength(3);
  });

  it("moving the same session repeatedly also counts", async () => {
    const { call, logLines } = makeApp();
    for (const t of ["10", "11", "12"]) ok(await call("reschedule_session", "ST001", "teen", { session_id: "S001", new_datetime: `2026-12-23T${t}:00:00+05:30` }));
    err(await call("reschedule_session", "ST001", "teen", { session_id: "S001", new_datetime: "2026-12-23T13:00:00+05:30" }), "invalid_request");
    expect(logLines()).toHaveLength(3);
  });

  it("the cap is per student: a sibling is unaffected", async () => {
    const { call } = makeApp();
    for (const [sid, t] of [["S003", "10"], ["S004", "11"], ["S036", "12"]]) {
      ok(await call("reschedule_session", "P004", "parent", { session_id: sid, new_datetime: `2026-12-2${sid === "S036" ? 9 : 3}T${t}:00:00+05:30` }));
    }
    ok(await call("reschedule_session", "P004", "parent", { session_id: "S002", new_datetime: "2026-12-23T13:00:00+05:30" })); // ST005
  });

  it("/reset gives the allowance back", async () => {
    const { call, app } = makeApp();
    for (const t of ["10", "11", "12"]) ok(await call("reschedule_session", "ST001", "teen", { session_id: "S001", new_datetime: `2026-12-23T${t}:00:00+05:30` }));
    const supertest = (await import("supertest")).default;
    await supertest(app).post("/reset");
    ok(await call("reschedule_session", "ST001", "teen", { session_id: "S001", new_datetime: "2026-12-23T13:00:00+05:30" }));
  });
});
