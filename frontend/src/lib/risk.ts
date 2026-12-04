import { useEffect, useState } from "react";
import { api } from "./api";
export type Horizon = 0 | 30 | 60 | 90;
export type StudyArea = "nepal" | "indore";
export type RiskLevel = "low" | "moderate" | "high" | "severe" | "unknown";
export type RiskFeature = GeoJSON.Feature<
  GeoJSON.LineString,
  {
    id: string;
    name: string;
    osmWayId: string;
    highway: string;
    lengthM: number;
    score: number | null;
    level: RiskLevel;
    reason: string;
    roadStatus: "unverified" | "closed";
    closureSource: string | null;
    confidence: { level: "low" | "medium" | "high"; reason: string };
  }
> & { id: string };
export type RiskSnapshot = {
  type: "FeatureCollection";
  revision: string;
  mode: "demo" | "live";
  horizonMinutes: Horizon;
  issuedAt: string | null;
  validAt: string | null;
  fetchedAt: string;
  syntheticInputs: boolean;
  scenarioLabel: string | null;
  modelVersion: string;
  notice: string;
  area: {
    id: string;
    name: string;
    bounds: number[];
    center: { lat: number; lng: number };
    source: string;
    licence: string;
    extractedAt: string;
  };
  summary: Record<RiskLevel | "total", number>;
  features: RiskFeature[];
};
export type RiskDetail = {
  revision: string;
  mode: "demo" | "live";
  horizonMinutes: Horizon;
  issuedAt: string | null;
  validAt: string | null;
  syntheticInputs: boolean;
  feature: RiskFeature;
  notice: string;
  factors: {
    key: string;
    label: string;
    weight: number;
    normalizedValue: number | null;
    contribution: number | null;
    source: string;
    rawValue: number | null;
    unit: string | null;
  }[];
  trend: {
    horizonMinutes: Horizon;
    score: number | null;
    level: RiskLevel;
    validAt: string | null;
  }[];
};
export type RiskHealth = {
  status: string;
  version: string;
  database: { engine: string; status: string };
  seed: { status: string; revision: string; segments: number; area: string };
  demoReady: boolean;
  liveRiskReady: boolean;
  routing?: { ready: boolean; engine: string; scenarioClosures: number };
};
export const HORIZONS: Horizon[] = [0, 30, 60, 90];
export const LEVELS: RiskLevel[] = [
  "low",
  "moderate",
  "high",
  "severe",
  "unknown",
];
export const LABELS: Record<RiskLevel, string> = {
  low: "Low",
  moderate: "Moderate",
  high: "High",
  severe: "Severe",
  unknown: "Unknown",
};
export const RANGES: Record<RiskLevel, string> = {
  low: "0–29",
  moderate: "30–59",
  high: "60–79",
  severe: "80–100",
  unknown: "Missing inputs",
};
export const AREA = { lat: 22.753, lng: 75.8985, name: "Vijay Nagar, Indore" };
export const AREA_BOUNDS = [75.887, 22.743, 75.91, 22.763];
export const STUDY_AREAS: Record<StudyArea, { name: string; shortName: string; id: string; bounds: number[] }> = {
  nepal: { name: "Kathmandu Valley, Nepal", shortName: "Nepal", id: "nepal-kathmandu", bounds: [85.310, 27.693, 85.325, 27.706] },
  indore: { name: "Vijay Nagar, Indore", shortName: "Indore", id: "indore-vijay-nagar", bounds: AREA_BOUNDS },
};
export function scenarioTime(iso: string | null) {
  return iso
    ? new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      }).format(new Date(iso))
    : "—";
}
export function assertSnapshot(snapshot: RiskSnapshot, horizon: Horizon, area: StudyArea = "indore") {
  if (
    snapshot.horizonMinutes !== horizon ||
    snapshot.mode !== "demo" ||
    snapshot.syntheticInputs !== true ||
    snapshot.area?.id !== STUDY_AREAS[area].id
  )
    throw new Error(
      "The backend returned a different forecast. Retry to synchronize the map.",
    );
  return snapshot;
}
export function useRiskData(
  enabled: boolean,
  horizon: Horizon,
  selectedId: string | null,
  refresh: number,
  area: StudyArea = "indore",
) {
  const [snapshot, setSnapshot] = useState<RiskSnapshot | null>(null),
    [error, setError] = useState(""),
    [loadedRefresh, setLoadedRefresh] = useState(-1);
  const [detail, setDetail] = useState<RiskDetail | null>(null),
    [detailError, setDetailError] = useState("");
  const [health, setHealth] = useState<RiskHealth | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setSnapshot(null);
    setError("");
    if (!enabled) return () => controller.abort();
    api<RiskSnapshot>(`/segments?horizon=${horizon}&mode=demo&area=${area}`, {
      signal: controller.signal,
    })
      .then((data) => {
        if (!controller.signal.aborted) {
          setSnapshot(assertSnapshot(data, horizon, area));
          setLoadedRefresh(refresh);
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e.message || "Road-risk data could not be loaded.");
      });
    api<RiskHealth>(`/risk/health?area=${area}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setHealth(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setHealth(null);
      });
    return () => controller.abort();
  }, [enabled, horizon, refresh, area]);
  const current =
    enabled && snapshot?.horizonMinutes === horizon && snapshot.area.id === STUDY_AREAS[area].id && loadedRefresh === refresh
      ? snapshot
      : null;
  useEffect(() => {
    const controller = new AbortController();
    setDetail(null);
    setDetailError("");
    if (!current || !selectedId) return () => controller.abort();
    api<RiskDetail>(
      `/segments/${encodeURIComponent(selectedId)}?horizon=${horizon}&mode=demo&area=${area}`,
      { signal: controller.signal },
    )
      .then((data) => {
        if (controller.signal.aborted) return;
        if (
          data.mode !== "demo" ||
          data.revision !== current.revision ||
          data.horizonMinutes !== horizon ||
          data.feature.id !== selectedId ||
          !data.syntheticInputs
        )
          throw new Error(
            "Road details do not match the displayed forecast. Retry.",
          );
        setDetail(data);
      })
      .catch((e) => {
        if (!controller.signal.aborted)
          setDetailError(e.message || "Road details are unavailable.");
      });
    return () => controller.abort();
  }, [current, selectedId, horizon, area]);
  const currentDetail =
    detail &&
    current &&
    detail.horizonMinutes === horizon &&
    detail.revision === current.revision &&
    detail.feature.id === selectedId
      ? detail
      : null;
  return {
    snapshot: current,
    error,
    detail: currentDetail,
    detailError,
    health,
    loading: enabled && !current && !error,
  };
}
