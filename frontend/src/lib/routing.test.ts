import { describe, expect, it } from "vitest";
import { assertRouting, type RoutingResult } from "./routing";
import type { RiskSnapshot } from "./risk";

const journey = {
  start: { lat: 22.75, lng: 75.9 },
  end: { lat: 22.76, lng: 75.91 },
};
const snapshot = {
  revision: "r-c0",
  horizonMinutes: 90,
  features: [
    { id: "road", properties: { level: "low", roadStatus: "unverified" } },
  ],
} as unknown as RiskSnapshot;
const response = {
  revision: "r-c0",
  horizonMinutes: 90,
  mode: "demo",
  syntheticInputs: true,
  request: journey,
  status: "ok",
  recommendedId: "recommended",
  routes: [{ id: "recommended", segmentIds: ["road"] }],
} as RoutingResult;

describe("route and map consistency", () => {
  it("accepts an eligible route from the displayed snapshot", () =>
    expect(assertRouting(response, snapshot, journey)).toBe(response));
  it.each([
    { revision: "r-c1" },
    { horizonMinutes: 60 },
    { mode: "live" },
    { syntheticInputs: false },
    { request: { ...journey, end: { lat: 22.74, lng: 75.9 } } },
  ])("rejects stale or unrelated route identity: %j", (patch) => {
    expect(() =>
      assertRouting(
        { ...response, ...patch } as RoutingResult,
        snapshot,
        journey,
      ),
    ).toThrow(/do not match/);
  });
  it.each([
    { level: "severe", roadStatus: "unverified" },
    { level: "unknown", roadStatus: "unverified" },
    { level: "low", roadStatus: "closed" },
  ])("never displays an excluded road: %j", (properties) => {
    expect(() =>
      assertRouting(
        response,
        { ...snapshot, features: [{ id: "road", properties }] } as RiskSnapshot,
        journey,
      ),
    ).toThrow(/excluded/);
  });
  it("rejects unknown segment IDs and routes in no-route responses", () => {
    expect(() =>
      assertRouting(response, { ...snapshot, features: [] }, journey),
    ).toThrow();
    expect(() =>
      assertRouting(
        { ...response, status: "no_acceptable_route" },
        snapshot,
        journey,
      ),
    ).toThrow();
  });
  it("preserves an explicit no-route result without fallback geometry", () => {
    const result = {
      ...response,
      status: "no_acceptable_route",
      recommendedId: null,
      routes: [],
    } as RoutingResult;
    expect(assertRouting(result, snapshot, journey)).toBe(result);
  });
});
