import { useEffect, useState } from "react";
import { api, type Point } from "./api";
import type { RiskSnapshot, RiskLevel } from "./risk";

export type Journey = { start: Point; end: Point };
export type RoutingConfig = {
  examples: (Journey & { id: string; name: string; description: string })[];
};
export type RiskRoute = {
  id: string;
  label: string;
  geometry: GeoJSON.LineString;
  distanceM: number;
  durationSeconds: null;
  weightedCost: number;
  meanRisk: number;
  maxRisk: number;
  exposureM: Record<string, number>;
  segmentIds: string[];
  steps: {
    segmentId: string;
    name: string;
    distanceM: number;
    score: number;
    level: RiskLevel;
  }[];
};
export type RoutingResult = {
  status: "ok" | "no_acceptable_route" | "unavailable";
  reasonCode: string;
  reason: string;
  revision: string;
  mode: "demo" | "live";
  horizonMinutes: number;
  syntheticInputs: boolean;
  validAt: string | null;
  request: Journey;
  routes: RiskRoute[];
  recommendedId: string | null;
  endpoints: Record<
    string,
    {
      requested: Point;
      snapped: Point;
      distanceM: number;
      segmentId: string;
      name: string;
    }
  >;
  excluded: Record<string, number>;
  avoided: { segmentId: string; name: string; reason: string }[];
  baseline: { distanceM: number; excludedSegments: number } | null;
  confidence: { level: string; reason: string };
  notice: string;
};
export function assertRouting(
  result: RoutingResult,
  snapshot: RiskSnapshot,
  journey: Journey,
) {
  if (
    result.mode !== "demo" ||
    !result.syntheticInputs ||
    result.revision !== snapshot.revision ||
    result.horizonMinutes !== snapshot.horizonMinutes ||
    ["start", "end"].some((k) => {
      const key = k as keyof Journey;
      return (
        result.request[key].lat !== journey[key].lat ||
        result.request[key].lng !== journey[key].lng
      );
    })
  )
    throw new Error(
      "Route and map do not match. Refresh the map to recalculate.",
    );
  const roads = new Map(snapshot.features.map((f) => [f.id, f.properties]));
  if (
    (result.status !== "ok" && result.routes.length > 0) ||
    (result.status === "ok" &&
      !result.routes.some((r) => r.id === result.recommendedId)) ||
    result.routes.some(
      (r) =>
        !r.segmentIds.length ||
        r.segmentIds.some((id) => {
          const p = roads.get(id);
          return (
            !p ||
            p.roadStatus === "closed" ||
            p.level === "severe" ||
            p.level === "unknown"
          );
        }),
    )
  )
    throw new Error(
      "The returned route contains excluded or missing road data. No route is displayed.",
    );
  return result;
}
export function useRiskRouting(
  enabled: boolean,
  snapshot: RiskSnapshot | null,
  start: Point | null,
  end: Point | null,
  requested: boolean,
) {
  const [response, setResponse] = useState<{
    key: string;
    data: RoutingResult;
  } | null>(null);
  const [failure, setFailure] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const key =
    enabled && requested && snapshot && start && end
      ? JSON.stringify({
          revision: snapshot.revision,
          horizon: snapshot.horizonMinutes,
          start: { lat: start.lat, lng: start.lng },
          end: { lat: end.lat, lng: end.lng },
        })
      : "";
  useEffect(() => {
    if (!key || !snapshot) return;
    const controller = new AbortController();
    setResponse(null);
    setFailure(null);
    const body = { ...JSON.parse(key), mode: "demo" };
    body.area = snapshot.area.id === "nepal-kathmandu" ? "nepal" : "indore";
    api<RoutingResult>("/risk/routes", {
      method: "POST",
      body,
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted)
          setResponse({ key, data: assertRouting(data, snapshot, body) });
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setFailure({
            key,
            message: error.message || "The routing service is unavailable.",
          });
      });
    return () => controller.abort();
  }, [key]);
  const result = key && response?.key === key ? response.data : null;
  const error = key && failure?.key === key ? failure.message : "";
  return { result, error, loading: !!key && !result && !error };
}
