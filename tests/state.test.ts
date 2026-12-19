// tests/state.test.ts
import { readFileSync } from "node:fs";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { err, makeApp, ok } from "./helpers";

describe("action log and state", () => {
  it("each successful action appends exactly one JSON line", async () => {
    const { call, logLines } = makeApp();
    ok(await call("reschedule_session", "P014", "parent", { session_id: "S005", new_datetime: "2026-12-28T17:30:00+05:30" }));
    ok(await call("escalate_to_coach", "P009", "parent", { student_id: "ST009", reason: "mentor_change", summary: "Please change the mentor." }));
    ok(await call("log_feedback", "ST010", "teen", { text: "Too fast." }));
    const lines = logLines();
    expect(lines.map((l) => l.type)).toEqual(["reschedule_session", "escalate_to_coach", "log_feedback"]);
    expect(lines[0]).toMatchObject({ caller_id: "P014", role: "parent", session_id: "S005", student_id: "ST014", from: "2026-12-29T16:30:00+05:30", to: "2026-12-28T17:30:00+05:30" });
    expect(lines[1]).toMatchObject({ task_id: "T-0001", coach_id: "C02", reason: "mentor_change" });
    expect(lines[2]).toMatchObject({ feedback_id: "FB-0001", text: "Too fast." });
  });

  it("read tools write nothing; refused actions write nothing", async () => {
    const { call, logLines } = makeApp();
    await call("list_students", "P001", "parent");
    await call("get_roadmap", "P001", "parent");
    await call("escalate_to_coach", "P001", "parent", { student_id: "ST002", reason: "other", summary: "x" }); // forbidden
    await call("escalate_to_coach", "P001", "parent", { reason: "", summary: "x" }); // invalid
    await call("log_feedback", "P001", "parent", { text: "" }); // invalid
    await call("log_feedback", "P001", "parent", { student_id: "ST404", text: "hi" }); // not found
    expect(logLines()).toEqual([]);
  });

  it("ids are unique and increase", async () => {
    const { call } = makeApp();
    const a = ok(await call("escalate_to_coach", "P009", "parent", { reason: "other", summary: "one" })).task.task_id;
    const b = ok(await call("escalate_to_coach", "P009", "parent", { reason: "other", summary: "two" })).task.task_id;
    expect([a, b]).toEqual(["T-0001", "T-0002"]);
  });

  it("escalation goes to the student's own coach", async () => {
    const { call } = makeApp();
    expect(ok(await call("escalate_to_coach", "P004", "parent", { student_id: "ST005", reason: "x", summary: "y" })).task.coach_id).toBe("C01");
    expect(ok(await call("escalate_to_coach", "P004", "parent", { student_id: "ST006", reason: "x", summary: "y" })).task.coach_id).toBe("C02");
  });
});

describe("POST /reset", () => {
  it("restores moved sessions, zeroes ids and truncates the log", async () => {
    const { call, app, logPath } = makeApp();
    const sessions = async () => ok(await call("list_sessions", "P014", "parent", { student_id: "ST014" })).sessions;
    const original = await sessions();
    ok(await call("reschedule_session", "P014", "parent", { session_id: "S005", new_datetime: "2026-12-28T17:30:00+05:30" }));
    ok(await call("log_feedback", "ST010", "teen", { text: "x" }));
    expect(await sessions()).not.toEqual(original); // the change is visible to later calls
    expect(readFileSync(logPath, "utf8")).not.toBe("");

    const r = await request(app).post("/reset");
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, data: { reset: true } });

    expect(await sessions()).toEqual(original);
    expect(readFileSync(logPath, "utf8")).toBe("");
    expect(ok(await call("log_feedback", "ST010", "teen", { text: "x" })).feedback.feedback_id).toBe("FB-0001");
  });

  it("reset needs no body or credentials", async () => {
    const { app } = makeApp();
    expect((await request(app).post("/reset")).body.ok).toBe(true);
  });
});
