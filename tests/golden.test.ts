// tests/golden.test.ts
// Replay every call in data/sample_calls.json against a fresh app and compare with the expected response.
import { describe, expect, it } from "vitest";
import { makeApp, readData } from "./helpers";

const samples: any[] = readData("sample_calls.json");

describe("sample_calls.json", () => {
  for (const s of samples) {
    it(`${s.tool} (${s.request.caller_id})`, async () => {
      const { call } = makeApp();
      const got = await call(s.tool, s.request.caller_id, s.request.role, s.request.args);
      if (s.tool === "search_faqs") {
        // Contract: the right entry comes first; how the rest is matched is up to us.
        expect(got.ok).toBe(true);
        expect(got.data.results[0]).toEqual(s.response.data.results[0]);
      } else {
        expect(got).toEqual(s.response); // ids like T-0001 / FB-0001 are what the sample shows too
      }
    });
  }

  it("covers all 8 tools", () => {
    expect(new Set(samples.map((s) => s.tool)).size).toBe(8);
  });
});
