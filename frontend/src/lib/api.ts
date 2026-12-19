export type Point = { lat: number; lng: number; name?: string };
export type Observation = Point & {
  id: string;
  category: string;
  severity: "moderate" | "high";
  note: string;
  radius: number;
  status: "pending" | "verified" | "rejected" | "resolved";
  createdAt: string;
};
export type Weather = {
  requested: Point;
  timezone: string;
  fetchedAt: string;
  current: {
    time: number;
    temperature_2m: number;
    precipitation: number;
    weather_code: number;
    wind_speed_10m: number;
  };
  hourly: {
    time: number[];
    precipitation: (number | null)[];
    precipitation_probability: (number | null)[];
  };
};
export type Route = {
  id: number;
  distance: number;
  duration: number;
  geometry: GeoJSON.LineString;
  weatherPoints: Point[];
  conflicts: string[];
  steps: { name: string; distance: number; type: string; modifier: string }[];
};
export type Routes = {
  routes: Route[];
  waypoints: { distance: number }[];
  fetchedAt: string;
  activeReportsChecked: number;
};
export type Evidence = {
  routes: {
    id: number;
    complete: boolean;
    maxTotalMm: number | null;
    peakMm: number | null;
    availableSamples: number;
    modelCells: number;
  }[];
  fetchedAt: string;
  periodStart: number;
  periodEnd: number;
};
export type Place = Point & {
  id: string;
  name: string;
  source: string;
  emergency: string;
};
export type SearchResult = {
  geometry: { coordinates: [number, number] };
  properties: {
    name?: string;
    street?: string;
    city?: string;
    country?: string;
  };
};
export type Health = {
  status: string;
  mode: string;
  version: string;
  sources: Record<string, string>;
};
export const INITIAL: Point = {
  lat: 27.6995,
  lng: 85.3175,
  name: "Kathmandu, Nepal",
};
export const CITIES = [
  INITIAL,
  { lat: 22.7533, lng: 75.8937, name: "Indore, India" },
  { lat: 25.2048, lng: 55.2708, name: "Dubai, UAE" },
];
export const DISCLAIMER =
  "JalRakshak shows estimated risk using available data. Conditions can change quickly. Follow official emergency instructions and never enter moving flood water.";
export function normalize(p: Point): Point {
  if (
    !Number.isFinite(p.lat) ||
    !Number.isFinite(p.lng) ||
    Math.abs(p.lat) > 85
  )
    throw new Error("Select a location between 85°S and 85°N.");
  return { ...p, lng: ((((p.lng + 180) % 360) + 360) % 360) - 180 };
}
export const coords = (p: Point) =>
  `${p.lat.toFixed(4)}°, ${normalize(p).lng.toFixed(4)}°`;
export const queryPoint = (p: Point) => {
  const q = normalize(p);
  return `lat=${q.lat.toFixed(4)}&lng=${q.lng.toFixed(4)}`;
};
export function distance(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const amount = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n)
    ? "—"
    : n > 0 && n < 0.1
      ? "<0.1"
      : n.toFixed(1);
export const stamp = (value: string | number, zone = "UTC") =>
  new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: zone,
  }).format(new Date(typeof value === "number" ? value * 1000 : value));
export function forecastHours(w: Weather | null) {
  return w
    ? w.hourly.time
        .map((time, i) => ({
          time,
          rain: w.hourly.precipitation[i],
          chance: w.hourly.precipitation_probability[i],
        }))
        .filter((h) => h.time >= w.current.time)
        .slice(0, 12)
    : [];
}
export function rankRoutes(routes: Route[], evidence?: Evidence) {
  const complete =
    evidence?.routes.length === routes.length &&
    evidence.routes.every((r) => r.complete);
  return [...routes].sort(
    (a, b) =>
      a.conflicts.length - b.conflicts.length ||
      (complete
        ? evidence!.routes.find((r) => r.id === a.id)!.maxTotalMm! -
          evidence!.routes.find((r) => r.id === b.id)!.maxTotalMm!
        : 0) ||
      a.duration - b.duration,
  );
}
export const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(
  /\/+$/,
  "",
);
export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const signals = [
    AbortSignal.timeout(25000),
    ...(options.signal ? [options.signal] : []),
  ];
  const response = await fetch(`${API_BASE}/api${path}`, {
    method: options.method || "GET",
    credentials: "include", // TEMPORARY AUTH - replace with real provider
    signal: AbortSignal.any(signals),
    headers: options.body ? { "Content-Type": "application/json" } : {},
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      data.error || "The server could not complete this request.",
    );
  return data;
}
