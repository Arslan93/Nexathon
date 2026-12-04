import { describe, expect, it } from "vitest";
import { assertSnapshot, scenarioTime, type RiskSnapshot } from "./risk";
describe("forecast response isolation", () => {
  it("rejects a late result for a different forecast horizon", () => {
    expect(() =>
      assertSnapshot(
        {
          horizonMinutes: 30,
          mode: "demo",
          syntheticInputs: true,
        } as RiskSnapshot,
        90,
      ),
    ).toThrow(/different forecast/);
  });
  it("does not accept live or unlabelled data as a demonstration", () => {
    expect(() =>
      assertSnapshot(
        {
          horizonMinutes: 90,
          mode: "live",
          syntheticInputs: false,
        } as RiskSnapshot,
        90,
      ),
    ).toThrow();
  });
  it("accepts only the requested labelled snapshot without rewriting it", () => {
    const data = {
      horizonMinutes: 60,
      mode: "demo",
      syntheticInputs: true,
      area: { id: "indore-vijay-nagar" },
    } as RiskSnapshot;
    expect(assertSnapshot(data, 60)).toBe(data);
  });
  it("rejects a response from another pilot area", () => {
    const data = {
      horizonMinutes: 60,
      mode: "demo",
      syntheticInputs: true,
      area: { id: "indore-vijay-nagar" },
    } as RiskSnapshot;
    expect(() => assertSnapshot(data, 60, "nepal")).toThrow(/different forecast/);
  });
  it("uses the scenario timestamp and preserves unknown time", () => {
    expect(scenarioTime("2026-07-15T10:30:00+05:30")).toBe("10:30");
    expect(scenarioTime(null)).toBe("—");
  });
});
