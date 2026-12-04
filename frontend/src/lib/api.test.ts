import { describe, it, expect, vi, afterEach } from "vitest";
import {
  normalize,
  queryPoint,
  distance,
  amount,
  rankRoutes,
  api,
  type Route,
  type Evidence,
} from "./api";
afterEach(() => vi.unstubAllGlobals());
describe("world-map boundary", () => {
  it("normalizes the Malaysia coordinates from the reported world-wrap bug", () => {
    const p = normalize({ lat: 2.80693, lng: 1541.90163 });
    expect(p.lng).toBeCloseTo(101.90163, 8);
    expect(queryPoint(p)).not.toContain("1541");
  });
  it("rejects invalid input rather than substituting coordinates", () => {
    expect(() => normalize({ lat: 91, lng: 30 })).toThrow();
    expect(() => normalize({ lat: 2, lng: NaN })).toThrow();
  });
  it("finds nearby points on either side of the date line", () => {
    expect(
      distance({ lat: 0, lng: 179.99 }, { lat: 0, lng: -179.99 }),
    ).toBeLessThan(2300);
  });
});
describe("route evidence", () => {
  const routes = [
    { id: 0, duration: 90, conflicts: [] },
    { id: 1, duration: 120, conflicts: [] },
    { id: 2, duration: 60, conflicts: ["report"] },
  ] as unknown as Route[];
  it("ranks local conflicts before weather and excludes incomplete weather from ordering", () => {
    const evidence = {
      routes: [
        { id: 0, complete: true, maxTotalMm: 5 },
        { id: 1, complete: false, maxTotalMm: null },
        { id: 2, complete: true, maxTotalMm: 0 },
      ],
    } as Evidence;
    expect(rankRoutes(routes, evidence).map((r) => r.id)).toEqual([0, 1, 2]);
  });
  it("uses complete weather evidence without modifying the API response", () => {
    const evidence = {
      routes: [
        { id: 0, complete: true, maxTotalMm: 5 },
        { id: 1, complete: true, maxTotalMm: 0 },
        { id: 2, complete: true, maxTotalMm: 0 },
      ],
    } as Evidence;
    expect(rankRoutes(routes, evidence).map((r) => r.id)).toEqual([1, 0, 2]);
    expect(routes[0].id).toBe(0);
  });
  it("distinguishes missing, zero and trace precipitation", () => {
    expect(amount(null)).toBe("—");
    expect(amount(0)).toBe("0.0");
    expect(amount(0.04)).toBe("<0.1");
  });
});
it("preserves the backend error message for a rejected request", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: "No driving route was returned." }),
    }),
  );
  await expect(api("/routes", { method: "POST", body: {} })).rejects.toThrow(
    "No driving route was returned.",
  );
});
