import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  api,
  API_BASE,
  amount,
  CITIES,
  coords,
  DISCLAIMER,
  distance,
  forecastHours,
  INITIAL,
  normalize,
  queryPoint,
  rankRoutes,
  stamp,
  type Evidence,
  type Health,
  type Observation,
  type Place,
  type Point,
  type Routes,
  type SearchResult,
  type Weather,
} from "./lib/api";
import {
  Brand,
  Button,
  Empty,
  Icon,
  IconButton,
  Modal,
  Notice,
  PanelHeading,
} from "./components/ui";
import { MapCanvas, type MapHandle } from "./components/MapCanvas";
import { Forecast, RainChart } from "./components/Weather";
import {
  RiskBriefing,
  RiskLegend,
  RiskTimeline,
  RoadInspector,
} from "./components/RiskWorkspace";
import { useRiskData, STUDY_AREAS, type StudyArea, type Horizon } from "./lib/risk";
import { useRiskRouting, type RoutingConfig } from "./lib/routing";
import { RiskRoutePlanner } from "./components/RiskRoutePlanner";
import nepalOutline from "./data/nepal-outline.json";
import "./styles/risk.css";
import "./styles/routing.css";

type Panel =
  | "overview"
  | "route"
  | "weather"
  | "reports"
  | "facilities"
  | "point"
  | "review"
  | "road"
  | "risk-route";
type Theme = "dark" | "light" | "system";
const nepalOutlinePath = nepalOutline.coordinates
  .map(([lng, lat], index) => `${index ? "L" : "M"}${(14 + (lng - 80.088425) / 8.086379 * 272).toFixed(1)},${(11 + (30.422717 - lat) / 4.024819 * 107).toFixed(1)}`)
  .join(" ") + " Z";
const pilotX = 14 + (85.3175 - 80.088425) / 8.086379 * 272;
const pilotY = 11 + (30.422717 - 27.6995) / 4.024819 * 107;
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";
function SheetHandle({
  expanded,
  onChange,
}: {
  expanded: boolean;
  onChange: (value: boolean) => void;
}) {
  const origin = useRef<number | null>(null),
    dragged = useRef(false);
  return (
    <button
      className="sheet-handle"
      aria-label={
        expanded ? "Collapse information panel" : "Expand information panel"
      }
      aria-expanded={expanded}
      onPointerDown={(e) => {
        origin.current = e.clientY;
        dragged.current = false;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => {
        if (
          origin.current !== null &&
          Math.abs(e.clientY - origin.current) > 30
        ) {
          onChange(e.clientY < origin.current);
          dragged.current = true;
        }
        origin.current = null;
      }}
      onClick={() => {
        if (!dragged.current) onChange(!expanded);
      }}
    >
      <span />
    </button>
  );
}
export function App() {
  const [selectedArea, setSelectedArea] = useState<StudyArea>("nepal"),
    [riskMode, setRiskMode] = useState(true),
    [horizon, setHorizon] = useState<Horizon>(0),
    [selectedRoad, setSelectedRoad] = useState<string | null>(null),
    [riskRefresh, setRiskRefresh] = useState(0),
    [areaFit, setAreaFit] = useState(0),
    [onlineTiles, setOnlineTiles] = useState(false);
  const risk = useRiskData(riskMode, horizon, selectedRoad, riskRefresh, selectedArea),
    riskFitted = useRef(false);
  const [riskStart, setRiskStart] = useState<Point | null>(null),
    [riskEnd, setRiskEnd] = useState<Point | null>(null),
    [riskRequested, setRiskRequested] = useState(false),
    [selectedRiskRoute, setSelectedRiskRoute] = useState("recommended"),
    [routingConfig, setRoutingConfig] = useState<RoutingConfig | null>(null),
    [closureBusy, setClosureBusy] = useState(false),
    [closureError, setClosureError] = useState("");
  const floodRoute = useRiskRouting(
    riskMode && !closureBusy,
    risk.snapshot,
    riskStart,
    riskEnd,
    riskRequested,
  );
  const previousPath = useRef<string | null>(null);
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      return (localStorage.getItem("jr-appearance") as Theme) || "dark";
    } catch {
      return "dark";
    }
  });
  const [panel, setPanel] = useState<Panel>("overview"),
    [expanded, setExpanded] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [presentation, setPresentation] = useState(false);
  const [modal, setModal] = useState<"status" | "demo" | "guide" | null>(null),
    [toast, setToast] = useState(""),
    [layersOpen, setLayersOpen] = useState(false);
  const [centre, setCentre] = useState<Point>(INITIAL),
    [zoom, setZoom] = useState(13),
    [start, setStart] = useState<Point | null>(INITIAL),
    [end, setEnd] = useState<Point | null>(null),
    [pick, setPick] = useState<"start" | "end" | "report" | null>(null),
    [point, setPoint] = useState<Point | null>(null);
  const [weather, setWeather] = useState<Weather | null>(null),
    [weatherError, setWeatherError] = useState(""),
    [weatherLoading, setWeatherLoading] = useState(true),
    [selectedHour, setSelectedHour] = useState(0),
    [weatherLast, setWeatherLast] = useState(""),
    [refresh, setRefresh] = useState(0);
  const [health, setHealth] = useState<Health | null>(null),
    [healthError, setHealthError] = useState(""),
    [authUser, setAuthUser] = useState<{
      name: string;
      email: string;
      role: string;
      permissions: string[];
    } | null>(null), // TEMPORARY AUTH - replace with real provider
    [reports, setReports] = useState<Observation[]>([]),
    [reportsError, setReportsError] = useState(""),
    [reportsLoaded, setReportsLoaded] = useState(false),
    [reportFilter, setReportFilter] = useState("all");
  const [routes, setRoutes] = useState<Routes | null>(null),
    [evidence, setEvidence] = useState<Evidence | null>(null),
    [routeError, setRouteError] = useState(""),
    [routeLoading, setRouteLoading] = useState(false),
    [evidenceError, setEvidenceError] = useState(""),
    [selectedRoute, setSelectedRoute] = useState(0),
    [fitToken, setFitToken] = useState(0);
  const [search, setSearch] = useState(""),
    [results, setResults] = useState<SearchResult[]>([]),
    [searchError, setSearchError] = useState(""),
    [searchLoading, setSearchLoading] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]),
    [placesLoading, setPlacesLoading] = useState(false),
    [placesError, setPlacesError] = useState("");
  const [layers, setLayers] = useState({ reports: true, places: true }),
    [radar, setRadar] = useState<{ host: string; path: string } | null>(null),
    [radarTime, setRadarTime] = useState(""),
    [radarLoading, setRadarLoading] = useState(false);
  const [reportPoint, setReportPoint] = useState<Point | null>(null),
    [reportBusy, setReportBusy] = useState(false),
    [reportError, setReportError] = useState(""),
    [reviewBusy, setReviewBusy] = useState("");
  const map = useRef<MapHandle | null>(null),
    routeSeq = useRef(0),
    searchSeq = useRef(0),
    placeSeq = useRef(0);
  const areaKey = queryPoint(centre),
    localScale = zoom >= 7;
  const locality =
    CITIES.find((c) => distance(centre, c) < 1800)?.name || "Selected map area";
  const hours = forecastHours(weather),
    hour = hours[selectedHour] || hours[0];
  const nearby = reports.filter((r) => distance(centre, r) <= 20000);
  const activeReports = nearby.filter(
    (r) =>
      !["rejected", "resolved"].includes(r.status) &&
      Date.now() - Date.parse(r.createdAt) < 21600000,
  );
  const showPanel = (next: Panel) => {
    if (
      riskMode &&
      next !== "overview" &&
      next !== "road" &&
      next !== "risk-route"
    ) {
      setRiskMode(false);
      setOnlineTiles(true);
      setSelectedRoad(null);
    }
    setPanel(next);
    setExpanded(true);
    setPresentation(false);
  };
  const notify = useCallback((text: string) => setToast(text), []);
  const mapMove = useCallback((p: Point, z: number) => {
    setCentre(p);
    setZoom(z);
  }, []);
  const mapReady = useCallback((handle: MapHandle) => {
    map.current = handle;
  }, []);
  const chooseStudyArea = (next: StudyArea) => {
    if (next === selectedArea) return;
    setSelectedArea(next);
    setHorizon(0);
    setSelectedRoad(null);
    setRiskStart(null);
    setRiskEnd(null);
    setRiskRequested(false);
    setRoutingConfig(null);
    setSelectedRiskRoute("recommended");
    setPanel("overview");
    setExpanded(false);
    setPresentation(false);
    riskFitted.current = false;
    previousPath.current = null;
    map.current?.fitArea(STUDY_AREAS[next].bounds);
  };
  const switchView = (demo: boolean) => {
    setRiskMode(demo);
    setRiskRequested(false);
    setClosureError("");
    setOnlineTiles(!demo);
    setSelectedRoad(null);
    setPanel("overview");
    setExpanded(false);
    setPresentation(false);
    setCollapsed(false);
    setPick(null);
    setLayersOpen(false);
    setRadar(null);
    clearRoute();
  };
  const requestAreaFit = () => {
    setExpanded(false);
    setAreaFit((n) => n + 1);
  };
  useEffect(() => {
    if (areaFit) map.current?.fitArea(risk.snapshot?.area.bounds || STUDY_AREAS[selectedArea].bounds);
  }, [areaFit, selectedArea]);
  const inspectRoad = (id: string) => {
    setSelectedRoad(id);
    showPanel("road");
  };
  useEffect(() => {
    if (!riskMode) {
      riskFitted.current = false;
      return;
    }
    if (risk.snapshot && !riskFitted.current) {
      map.current?.fitArea(risk.snapshot.area.bounds);
      riskFitted.current = true;
    }
  }, [riskMode, risk.snapshot]);

  useEffect(() => {
    const controller = new AbortController();
    api<RoutingConfig>(`/risk/config?area=${selectedArea}`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setRoutingConfig(data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [riskRefresh, selectedArea]);
  useEffect(() => {
    if (!riskMode || !riskRequested) return;
    const timer = setInterval(() => setRiskRefresh((n) => n + 1), 30000);
    return () => clearInterval(timer);
  }, [riskMode, riskRequested]);
  useEffect(() => {
    const result = floodRoute.result;
    if (!result) return;
    setSelectedRiskRoute((current) =>
      result.routes.some((r) => r.id === current)
        ? current
        : result.recommendedId || "recommended",
    );
    const path = result.routes[0]?.segmentIds.join(",") || "no-route";
    if (previousPath.current && previousPath.current !== path)
      notify(
        result.status === "ok"
          ? "Route updated for this forecast and current scenario closures."
          : "No acceptable route remains at this forecast. The previous route has been removed.",
      );
    if (previousPath.current !== path && result.status === "ok") {
      if (matchMedia("(max-width: 760px)").matches && !previousPath.current)
        setExpanded(false);
      setFitToken((n) => n + 1);
    }
    previousPath.current = path;
  }, [floodRoute.result, notify]);
  const changeClosure = async (id: string, status: "closed" | "unverified") => {
    if (!risk.snapshot || closureBusy) return;
    setClosureBusy(true);
    setClosureError("");
    try {
      await api(`/risk/segments/${encodeURIComponent(id)}/status?area=${selectedArea}`, {
        method: "PATCH",
        body: { status, revision: risk.snapshot.revision },
      });
      notify(
        status === "closed"
          ? "Scenario closure saved. Rechecking routes against the updated road state."
          : "Scenario closure removed. Actual access remains unverified.",
      );
    } catch (error) {
      setClosureError(message(error));
    } finally {
      setRiskRefresh((n) => n + 1);
      setClosureBusy(false);
    }
  };
  const riskRoadEndpoint = (type: "start" | "end") => {
    if (!risk.detail) return;
    const road = risk.detail.feature;
    const line = road.geometry.coordinates;
    const lengths = line
      .slice(1)
      .map((p, i) =>
        distance(
          { lat: line[i][1], lng: line[i][0] },
          { lat: p[1], lng: p[0] },
        ),
      );
    let remaining = lengths.reduce((a, b) => a + b, 0) / 2;
    let chosen = line[0];
    for (let i = 0; i < lengths.length; i++) {
      if (remaining <= lengths[i]) {
        const t = lengths[i] ? remaining / lengths[i] : 0;
        chosen = [
          line[i][0] + (line[i + 1][0] - line[i][0]) * t,
          line[i][1] + (line[i + 1][1] - line[i][1]) * t,
        ];
        break;
      }
      remaining -= lengths[i];
    }
    const [lng, lat] = chosen;
    endpoint(type, { lat, lng, name: road.properties.name });
  };
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
    };
    apply();
    media.addEventListener("change", apply);
    try {
      localStorage.setItem("jr-appearance", theme);
    } catch {}
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(timer);
  }, [toast]);
  const refreshStatus = useCallback(async () => {
    await Promise.allSettled([
      api<Health>("/health")
        .then((d) => {
          setHealth(d);
          setHealthError("");
        })
        .catch((e) => {
          setHealth(null);
          setHealthError(message(e));
        }),
      api<{ reports: Observation[] }>("/state")
        .then((d) => {
          setReports(d.reports);
          setReportsLoaded(true);
          setReportsError("");
        })
        .catch((e) => setReportsError(message(e))),
    ]);
  }, []);
  useEffect(() => {
    refreshStatus();
    const timer = setInterval(refreshStatus, 60000);
    return () => clearInterval(timer);
  }, [refreshStatus]);
  // TEMPORARY AUTH - replace with real provider
  useEffect(() => {
    api<{
      user: {
        name: string;
        email: string;
        role: string;
        permissions: string[];
      } | null;
    }>("/auth/me")
      .then((d) => setAuthUser(d.user || null))
      .catch(() => setAuthUser(null));
  }, []);
  const can = (perm: string) =>
    !authUser ? true : authUser.permissions.includes(perm);
  const logout = async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {}
    location.assign(API_BASE ? `${API_BASE}/login` : "/login");
  };
  useEffect(() => {
    const controller = new AbortController();
    setWeather(null);
    setWeatherError("");
    setWeatherLoading(localScale && !riskMode);
    setSelectedHour(0);
    if (!localScale || riskMode) return () => controller.abort();
    const timer = setTimeout(() => {
      api<Weather>("/weather?" + areaKey, { signal: controller.signal })
        .then((w) => {
          if (!controller.signal.aborted) {
            setWeather(w);
            setWeatherLast(w.fetchedAt);
          }
        })
        .catch((e) => {
          if (!controller.signal.aborted) setWeatherError(message(e));
        })
        .finally(() => {
          if (!controller.signal.aborted) setWeatherLoading(false);
        });
    }, 650);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [areaKey, localScale, refresh, riskMode]);
  useEffect(() => {
    if (fitToken) map.current?.fit();
  }, [fitToken]);
  const clearRoute = () => {
    routeSeq.current++;
    setRoutes(null);
    setEvidence(null);
    setRouteError("");
    setEvidenceError("");
    setRouteLoading(false);
  };
  const endpoint = (type: "start" | "end", p: Point) => {
    try {
      p = normalize(p);
      if (riskMode) {
        type === "start" ? setRiskStart(p) : setRiskEnd(p);
        setSelectedRoad(null);
        setPick(null);
        showPanel("risk-route");
        return;
      }
      type === "start" ? setStart(p) : setEnd(p);
      clearRoute();
      setPick(null);
      showPanel("route");
    } catch (e) {
      notify(message(e));
    }
  };
  const mapPick = (p: Point) => {
    if (riskMode) {
      if (pick === "start" || pick === "end") {
        endpoint(pick, p);
        return;
      }
      notify(
        "Select a coloured road, or use Inspect roads, to see its forecast.",
      );
      return;
    }
    if (pick === "report") {
      setReportError("");
      setReportPoint(p);
      setPick(null);
    } else if (pick) endpoint(pick, p);
    else {
      setPoint(p);
      showPanel("point");
    }
  };
  const chooseOnMap = (type: "start" | "end" | "report") => {
    setPick(type);
    setExpanded(false);
    setPresentation(false);
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPick(null);
        setLayersOpen(false);
        setResults([]);
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, []);
  const calculateRoute = async (fit = true) => {
    if (!start || !end) {
      notify("Choose a starting point and destination.");
      return;
    }
    const token = ++routeSeq.current;
    setRouteLoading(true);
    setRouteError("");
    setEvidenceError("");
    setEvidence(null);
    setRoutes(null);
    try {
      const data = await api<Routes>("/routes", {
        method: "POST",
        body: { start: normalize(start), end: normalize(end) },
      });
      if (token !== routeSeq.current) return;
      setRoutes(data);
      setSelectedRoute(data.routes[0].id);
      if (matchMedia("(max-width: 760px)").matches) setExpanded(false);
      if (fit) setFitToken((n) => n + 1);
      try {
        const forecast = await api<Evidence>("/route-weather", {
          method: "POST",
          body: {
            routes: data.routes.map((r) => ({
              id: r.id,
              points: r.weatherPoints,
            })),
          },
        });
        if (token !== routeSeq.current) return;
        setEvidence(forecast);
        const ranked = rankRoutes(data.routes, forecast);
        setRoutes({ ...data, routes: ranked });
        setSelectedRoute(ranked[0].id);
      } catch (e) {
        if (token === routeSeq.current) setEvidenceError(message(e));
      }
    } catch (e) {
      if (token === routeSeq.current) setRouteError(message(e));
    } finally {
      if (token === routeSeq.current) setRouteLoading(false);
    }
  };
  const searchPlaces = async (e: FormEvent) => {
    e.preventDefault();
    if (search.trim().length < 3) return;
    const token = ++searchSeq.current;
    setSearchLoading(true);
    setSearchError("");
    setResults([]);
    try {
      const data = await api<{ features: SearchResult[] }>(
        "/search?" + areaKey + "&q=" + encodeURIComponent(search.trim()),
      );
      if (token === searchSeq.current) {
        setResults(data.features);
        if (!data.features.length)
          setSearchError("No matching place. Add the city or country name.");
      }
    } catch (e) {
      if (token === searchSeq.current) setSearchError(message(e));
    } finally {
      if (token === searchSeq.current) setSearchLoading(false);
    }
  };
  const chooseResult = (r: SearchResult, type: "start" | "end" | "area") => {
    const p = normalize({
      lat: r.geometry.coordinates[1],
      lng: r.geometry.coordinates[0],
      name: r.properties.name || r.properties.street || "Selected place",
    });
    if (type !== "area") endpoint(type, p);
    map.current?.go(p, 14);
    setResults([]);
    setSearchError("");
  };
  const hospitals = async () => {
    showPanel("facilities");
    setPlacesLoading(true);
    setPlacesError("");
    const token = ++placeSeq.current;
    try {
      const data = await api<{ places: Place[] }>("/places?" + areaKey);
      if (token === placeSeq.current) setPlaces(data.places);
    } catch (e) {
      if (token === placeSeq.current) setPlacesError(message(e));
    } finally {
      if (token === placeSeq.current) setPlacesLoading(false);
    }
  };
  const locate = () => {
    if (!navigator.geolocation) {
      notify(
        "Device location is unavailable. Choose a starting point on the map.",
      );
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const q = {
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          name: "Your location",
        };
        endpoint("start", q);
        map.current?.go(q, 14);
      },
      () =>
        notify(
          "Location permission was not provided. You can select a point on the map.",
        ),
      { timeout: 10000, maximumAge: 60000 },
    );
  };
  const radarToggle = async () => {
    if (radar) {
      setRadar(null);
      return;
    }
    setRadarLoading(true);
    try {
      const d = await api<{
        host: string;
        frames: { path: string; time: number }[];
      }>("/radar");
      const frame = d.frames.at(-1);
      if (
        d.host !== "https://tilecache.rainviewer.com" ||
        !frame?.path.startsWith("/v2/radar/")
      )
        throw new Error("No radar frame is available.");
      setRadar({ host: d.host, path: frame.path });
      setRadarTime(stamp(frame.time) + " UTC");
      notify("Radar shows precipitation. It does not measure street flooding.");
    } catch (e) {
      notify(message(e));
    } finally {
      setRadarLoading(false);
    }
  };
  const submitReport = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!reportPoint) return;
    const form = e.currentTarget,
      values = new FormData(form);
    setReportBusy(true);
    setReportError("");
    try {
      await api("/reports", {
        method: "POST",
        body: {
          ...reportPoint,
          category: values.get("category"),
          severity: values.get("severity"),
          note: values.get("note"),
          observed: values.get("observed") === "on",
        },
      });
      setReportPoint(null);
      await refreshStatus();
      showPanel("reports");
      notify("Observation saved locally. Status: unreviewed.");
    } catch (e) {
      setReportError(message(e));
    } finally {
      setReportBusy(false);
    }
  };
  const review = async (id: string, status: string) => {
    setReviewBusy(id);
    try {
      await api("/reports/" + id, { method: "PATCH", body: { status } });
      await refreshStatus();
      if (routes) await calculateRoute(false);
      notify("Local review saved. This is not official verification.");
    } catch (e) {
      notify(message(e));
    } finally {
      setReviewBusy("");
    }
  };
  const selected = routes?.routes.find((r) => r.id === selectedRoute),
    selectedEvidence = evidence?.routes.find((r) => r.id === selectedRoute);
  const weatherProps = {
    weather,
    selected: selectedHour,
    onSelect: setSelectedHour,
    error: weatherError,
    loading: weatherLoading,
    zoom,
  };

  const briefing = (
    <>
      <PanelHeading
        label="AREA BRIEFING"
        title={locality}
        action={
          <IconButton
            icon="refresh"
            label="Refresh local data"
            onClick={() => {
              setRefresh((n) => n + 1);
              refreshStatus();
            }}
          />
        }
      />
      <p className="coordinate-label mono">{coords(centre)}</p>
      <div className="weather-current">
        <div>
          <span className="eyebrow">MODEL TEMPERATURE</span>
          <strong className="mono">
            {amount(weather?.current.temperature_2m)}
            <small>°C</small>
          </strong>
        </div>
        <Icon
          name={weather && weather.current.precipitation > 0 ? "rain" : "sun"}
          size={40}
        />
      </div>
      <div className="weather-pair">
        <div>
          <span>Hourly precipitation</span>
          <strong className="mono">
            {amount(hour?.rain)} <small>mm</small>
          </strong>
        </div>
        <div>
          <span>Rain probability</span>
          <strong className="mono">
            {hour?.chance ?? "—"}
            <small>%</small>
          </strong>
        </div>
      </div>
      <RainChart weather={weather} />
      <p className="source-line">
        {weather
          ? "Open-Meteo · " +
            stamp(weather.current.time, weather.timezone) +
            " " +
            weather.timezone
          : weatherLoading
            ? "Retrieving weather model…"
            : weatherError || "Zoom in to load local weather."}
      </p>
      <div className="section-rule" />
      <div className="assessment">
        <span className="eyebrow">STREET FLOOD ASSESSMENT</span>
        <div>
          <span className="unknown-symbol">—</span>
          <h3>Not assessed</h3>
        </div>
        <p>
          Weather-model data does not assess street flooding. Flood depth,
          drainage and official closures are not connected.
        </p>
        <button className="text-button" onClick={() => setModal("status")}>
          View data coverage <Icon name="info" size={14} />
        </button>
      </div>
      <div className="section-rule" />
      <button className="summary-link" onClick={() => showPanel("reports")}>
        <span>
          <Icon name="pin" size={17} />
          Local observations
        </span>
        <strong className="mono">
          {reportsError || !reportsLoaded ? "—" : activeReports.length}
        </strong>
      </button>
      <p className="source-line">Within 20 km · last 6 hours</p>
    </>
  );
  const reportList = (authority = false) => (
    <>
      <PanelHeading
        label={authority ? "LOCAL REVIEW · PROTOTYPE" : "COMMUNITY"}
        title={authority ? "Observation queue" : "Local observations"}
      />
      {authority && (
        <Notice>
          Review on this computer only. These actions do not represent a
          municipal authority or dispatch responders.
        </Notice>
      )}
      <label className="filter-label">
        Status
        <select
          value={reportFilter}
          onChange={(e) => setReportFilter(e.target.value)}
        >
          <option value="all">All reports</option>
          <option value="pending">Unreviewed</option>
          <option value="verified">Locally reviewed</option>
          <option value="resolved">Resolved</option>
          <option value="rejected">Rejected</option>
        </select>
      </label>
      {!reportsLoaded && !reportsError ? (
        <Empty title="Loading local observations">
          Checking reports stored on this computer.
        </Empty>
      ) : reportsError ? (
        <Notice role="alert">
          {reportsError}
          <Button onClick={refreshStatus}>Retry</Button>
        </Notice>
      ) : nearby.filter(
          (r) => reportFilter === "all" || r.status === reportFilter,
        ).length ? (
        nearby
          .filter((r) => reportFilter === "all" || r.status === reportFilter)
          .map((r) => (
            <article className="incident-row" key={r.id}>
              <div className="incident-heading">
                <h3>{r.category}</h3>
                <span className="neutral-badge">
                  {r.status === "verified"
                    ? "Locally reviewed"
                    : r.status === "pending"
                      ? "Unreviewed"
                      : r.status}
                </span>
              </div>
              <p>{r.note}</p>
              <span className="source-line mono">
                {coords(r)} · {stamp(r.createdAt)} UTC
              </span>
              <div className="incident-actions">
                <Button icon="pin" onClick={() => map.current?.go(r, 17)}>
                  Locate
                </Button>
                {authority &&
                  can("observation:review") &&
                  r.status === "pending" && (
                  <>
                    <Button
                      disabled={reviewBusy === r.id}
                      onClick={() => review(r.id, "verified")}
                    >
                      Confirm locally
                    </Button>
                    <Button
                      disabled={reviewBusy === r.id}
                      onClick={() => review(r.id, "rejected")}
                    >
                      Reject
                    </Button>
                  </>
                )}
                {authority &&
                  can("observation:review") &&
                  r.status === "verified" && (
                  <Button onClick={() => review(r.id, "resolved")}>
                    Resolve
                  </Button>
                )}
              </div>
            </article>
          ))
      ) : (
        <Empty icon="pin" title="No observations in this area">
          Reports will appear here when someone submits an actual observation.
          An empty list does not confirm safe roads.
        </Empty>
      )}
      <Button icon="plus" onClick={() => chooseOnMap("report")}>
        New observation
      </Button>
    </>
  );
  let inspector: ReactNode = null;
  if (panel === "road")
    inspector = (
      <RoadInspector
        detail={risk.detail}
        error={risk.detailError || risk.error}
        onRetry={() => setRiskRefresh((n) => n + 1)}
        onHorizon={setHorizon}
        onStart={() => riskRoadEndpoint("start")}
        onEnd={() => riskRoadEndpoint("end")}
        onClosure={() =>
          risk.detail &&
          changeClosure(
            risk.detail.feature.id,
            risk.detail.feature.properties.roadStatus === "closed"
              ? "unverified"
              : "closed",
          )
        }
        closureBusy={closureBusy}
        closureError={closureError}
        onRoute={() => showPanel("risk-route")}
      />
    );
  if (panel === "risk-route")
    inspector = (
      <RiskRoutePlanner
        start={riskStart}
        end={riskEnd}
        snapshot={risk.snapshot}
        result={floodRoute.result}
        error={floodRoute.error || risk.error}
        loading={floodRoute.loading}
        requested={riskRequested}
        selected={selectedRiskRoute}
        config={routingConfig}
        closureBusy={closureBusy}
        closureError={closureError}
        canCreateClosure={can("closure:create")}
        canRemoveClosure={can("closure:remove")}
        onPick={chooseOnMap}
        onSwap={() => {
          setRiskStart(riskEnd);
          setRiskEnd(riskStart);
        }}
        onLocate={locate}
        onCalculate={() => {
          setRiskRequested(true);
          setRiskRefresh((n) => n + 1);
        }}
        onExample={(journey) => {
          setRiskStart(journey.start);
          setRiskEnd(journey.end);
          setRiskRequested(true);
          setSelectedRoad(null);
        }}
        onSelect={setSelectedRiskRoute}
        onRoad={inspectRoad}
        onClosure={changeClosure}
        onRefresh={() => {
          setClosureError("");
          setRiskRefresh((n) => n + 1);
        }}
        onFit={() => {
          setExpanded(false);
          setFitToken((n) => n + 1);
        }}
      />
    );
  if (panel === "point" && point)
    inspector = (
      <>
        <PanelHeading label="MAP LOCATION" title="Selected point" />
        <p className="point-coordinate mono">{coords(point)}</p>
        <p className="body-copy">Choose how to use this location.</p>
        <div className="stack">
          <Button icon="locate" onClick={() => endpoint("start", point)}>
            Use as starting point
          </Button>
          <Button
            variant="primary"
            icon="route"
            onClick={() => endpoint("end", point)}
          >
            Use as destination
          </Button>
          <Button
            icon="plus"
            onClick={() => {
              setReportError("");
              setReportPoint(point);
            }}
          >
            Report observation here
          </Button>
        </div>
        <Notice>Flood conditions at this point are unknown.</Notice>
      </>
    );
  if (panel === "route")
    inspector = (
      <>
        <PanelHeading label="JOURNEY PLANNER" title="Compare road options" />
        <div className="route-inputs">
          {(
            [
              ["start", start, "Starting point"],
              ["end", end, "Destination"],
            ] as const
          ).map(([type, p, label]) => (
            <button
              key={type}
              onClick={() => chooseOnMap(type)}
              className="endpoint-input"
            >
              <span className={"endpoint-key " + type}>
                {type === "start" ? "A" : "B"}
              </span>
              <span>
                <small>{label}</small>
                <strong>
                  {p?.name || (p ? coords(p) : "Choose a point on the map")}
                </strong>
              </span>
              <Icon name="pin" size={17} />
            </button>
          ))}
        </div>
        <div className="two-actions">
          <Button variant="quiet" icon="locate" onClick={locate}>
            My location
          </Button>
          <Button
            variant="quiet"
            icon="swap"
            onClick={() => {
              if (start && end) {
                setStart(end);
                setEnd(start);
                clearRoute();
              }
            }}
            disabled={!end}
          >
            Swap
          </Button>
        </div>
        <Button
          className="full-width"
          variant="primary"
          icon="route"
          disabled={!start || !end || routeLoading}
          onClick={() => calculateRoute()}
        >
          {routeLoading ? "Comparing…" : "Compare routes"}
        </Button>
        <p className="source-line">Driving · endpoints within 100 km</p>
        {routeError && <Notice role="alert">{routeError}</Notice>}
        {routes ? (
          <>
            <div className="route-options">
              {routes.routes.map((r) => {
                const w = evidence?.routes.find((w) => w.id === r.id);
                return (
                  <button
                    key={r.id}
                    className={
                      "route-option " +
                      (r.id === selectedRoute ? "selected" : "")
                    }
                    aria-pressed={r.id === selectedRoute}
                    onClick={() => setSelectedRoute(r.id)}
                  >
                    <div>
                      <strong className="mono">
                        {Math.ceil(r.duration / 60)} <small>min</small>
                      </strong>
                      <span className="mono">
                        {(r.distance / 1000).toFixed(1)} km
                      </span>
                    </div>
                    <span>
                      Route {r.id + 1} ·{" "}
                      {r.conflicts.length
                        ? `${r.conflicts.length} local report conflict(s)`
                        : "Flood conditions unknown"}
                    </span>
                    <small>
                      {w
                        ? amount(w.maxTotalMm) + " mm · max sampled 3-hour rain"
                        : evidenceError
                          ? "Route weather unavailable"
                          : "Checking forecast along route…"}
                    </small>
                  </button>
                );
              })}
            </div>
            {selectedEvidence && (
              <div className="evidence-grid">
                <div>
                  <span>Weather samples</span>
                  <strong className="mono">
                    {selectedEvidence.availableSamples}/5
                  </strong>
                </div>
                <div>
                  <span>Hourly peak</span>
                  <strong className="mono">
                    {amount(selectedEvidence.peakMm)} mm
                  </strong>
                </div>
              </div>
            )}
            <Notice>
              {routes.routes.every((r) => r.conflicts.length)
                ? "Every returned route intersects a locally reviewed observation. No conflict-free option was returned."
                : "These are driving options with weather and local report checks. Flood safety is unverified."}
            </Notice>
            {selected && (
              <details className="directions">
                <summary>
                  Road-by-road directions ({selected.steps.length})
                </summary>
                <ol>
                  {selected.steps.map((s, i) => (
                    <li key={i}>
                      <span>
                        {s.type.replaceAll("_", " ")} {s.modifier} ·{" "}
                        {s.name || "Unnamed road"}
                      </span>
                      <small className="mono">{Math.round(s.distance)} m</small>
                    </li>
                  ))}
                </ol>
              </details>
            )}
            <p className="source-line">
              OSRM · retrieved {stamp(routes.fetchedAt)} UTC
              <br />
              Road snapping:{" "}
              {routes.waypoints
                .map((w) => Math.round(w.distance) + " m")
                .join(" / ")}
            </p>
          </>
        ) : (
          !routeError && (
            <Empty
              icon="route"
              title={
                routeLoading
                  ? "Finding road options"
                  : "Start with a destination"
              }
            >
              {routeLoading
                ? "Requesting the road network and checking available alternatives."
                : "Search above or select a point on the map. Choose both endpoints to compare road options."}
            </Empty>
          )
        )}
        <Button variant="quiet" icon="building" onClick={hospitals}>
          Find nearby hospitals
        </Button>
      </>
    );
  if (panel === "weather")
    inspector = (
      <>
        <PanelHeading label="WEATHER MODEL" title="Next 12 hours" />
        <p className="coordinate-label mono">{coords(centre)}</p>
        <RainChart weather={weather} />
        <Forecast {...weatherProps} />
        <Button icon="refresh" onClick={() => setRefresh((n) => n + 1)}>
          Update for map centre
        </Button>
      </>
    );
  if (panel === "reports" || panel === "review")
    inspector = reportList(panel === "review");
  if (panel === "facilities")
    inspector = (
      <>
        <PanelHeading label="MAPPED FACILITIES" title="Nearby hospitals" />
        <p className="body-copy">
          OpenStreetMap listings within 6 km of the search centre. Emergency
          capacity and access are unverified.
        </p>
        <Button icon="refresh" disabled={placesLoading} onClick={hospitals}>
          {placesLoading ? "Searching…" : "Search current map area"}
        </Button>
        {placesError && <Notice role="alert">{placesError}</Notice>}
        {places.map((p) => (
          <article className="place-row" key={p.id}>
            <span className="facility-letter">H</span>
            <div>
              <h3>{p.name}</h3>
              <a href={p.source} target="_blank" rel="noreferrer">
                Map source
              </a>
              <Button
                icon="route"
                onClick={() => {
                  endpoint("end", p);
                  map.current?.go(p);
                }}
              >
                Set destination
              </Button>
            </div>
          </article>
        ))}
        {!places.length && !placesLoading && !placesError && (
          <Empty icon="building" title="No listings returned">
            Try another map area or search for a hospital by name.
          </Empty>
        )}
      </>
    );

  return (
    <div
      className={`app ${riskMode ? "risk-mode" : "live-mode"} ${presentation ? "presentation" : ""} ${collapsed ? "briefing-collapsed" : ""} ${panel !== "overview" ? "has-inspector" : ""} ${expanded ? "sheet-expanded" : ""}`}
    >
      <a className="skip-link" href="#workspace-actions">
        Skip to map actions
      </a>
      <header className="app-header">
        <Brand />
        <nav className="main-nav" aria-label="Primary navigation">
          <button
            aria-label="Citizen map"
            className={panel !== "review" ? "active" : ""}
            onClick={() => {
              setPanel("overview");
              setExpanded(false);
            }}
          >
            <Icon name="map" size={17} />
            <span>Citizen map</span>
          </button>
          <button
            aria-label="Authority workspace"
            className={panel === "review" ? "active" : ""}
            onClick={() => showPanel("review")}
          >
            <Icon name="shield" size={17} />
            <span>Authority workspace</span>
          </button>
          {can("demo:control") && (
            <button aria-label="Demo controls" onClick={() => setModal("demo")}>
              <Icon name="play" size={17} />
              <span>Demo controls</span>
            </button>
          )}
        </nav>
        <div className="header-controls">
          <span className="mode-label">
            {riskMode ? "DEMO DATA · SCENARIO" : "LIVE SOURCES"}
          </span>
          {can("status:view") && (
            <IconButton
              icon="activity"
              label="System status and data coverage"
              onClick={() => setModal("status")}
            />
          )}
          <label className="theme-control">
            <Icon name={theme === "light" ? "sun" : "moon"} size={18} />
            <span className="sr-only">Appearance</span>
            <select
              aria-label="Appearance"
              value={theme}
              onChange={(e) => setTheme(e.target.value as Theme)}
            >
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </select>
          </label>
          {/* TEMPORARY AUTH - replace with real provider */}
          {authUser ? (
            <div className="temp-auth-bar">
              {can("user:manage") && (
                <a
                  className="temp-auth-logout temp-auth-login"
                  href={API_BASE ? `${API_BASE}/admin/users` : "/admin/users"}
                >
                  Users
                </a>
              )}
              <span
                className="temp-auth-user"
                title={`${authUser.email} (${authUser.role})`}
              >
                {authUser.name} · {authUser.role}
              </span>
              <button
                type="button"
                className="temp-auth-logout"
                onClick={logout}
              >
                Logout
              </button>
            </div>
          ) : (
            <a
              className="temp-auth-logout temp-auth-login"
              href={API_BASE ? `${API_BASE}/login` : "/login"}
            >
              Sign in
            </a>
          )}
        </div>
      </header>
      <main className="workspace" id="workspace-actions" tabIndex={-1}>
        <MapCanvas
          onReady={mapReady}
          onMove={mapMove}
          onPick={mapPick}
          onEndpoint={endpoint}
          onError={notify}
          start={riskMode ? riskStart : start}
          end={riskMode ? riskEnd : end}
          routes={riskMode ? null : routes}
          selected={selectedRoute}
          reports={riskMode ? [] : activeReports}
          places={riskMode ? [] : places}
          layers={layers}
          radar={radar}
          onRoute={setSelectedRoute}
          onReport={(id) => {
            showPanel("reports");
            setReportFilter("all");
            notify(
              "Selected local observation: " +
                (reports.find((r) => r.id === id)?.category || ""),
            );
          }}
          picking={!!pick}
          risk={risk.snapshot}
          riskMode={riskMode}
          studyArea={selectedArea}
          onlineTiles={onlineTiles}
          selectedRoad={selectedRoad}
          onRoad={inspectRoad}
          riskRoutes={riskMode ? floodRoute.result : null}
          selectedRiskRoute={selectedRiskRoute}
          onRiskRoute={setSelectedRiskRoute}
        />
        <aside
          className={`briefing context-panel ${panel === "overview" ? "mobile-active" : ""}`}
          aria-label="Area briefing"
        >
          <SheetHandle expanded={expanded} onChange={setExpanded} />
          <div className="panel-scroll">
            {riskMode ? (
              <RiskBriefing
                snapshot={risk.snapshot}
                areaName={STUDY_AREAS[selectedArea].name}
                error={risk.error}
                loading={risk.loading}
                onRoad={inspectRoad}
                onRetry={() => setRiskRefresh((n) => n + 1)}
              />
            ) : (
              briefing
            )}
          </div>
          <div className="briefing-actions">
            {riskMode ? (
              <>
                <Button
                  variant="primary"
                  icon="route"
                  onClick={() => showPanel("risk-route")}
                >
                  Find a safer route
                </Button>
                <Button icon="map" onClick={() => switchView(false)}>
                  Live weather & routes
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="primary"
                  icon="route"
                  onClick={() => showPanel("route")}
                >
                  Plan a route
                </Button>
                <Button icon="plus" onClick={() => chooseOnMap("report")}>
                  Report an observation
                </Button>
              </>
            )}
          </div>
        </aside>
        <div className="view-mode-switch" aria-label="Map mode">
          <button aria-pressed={riskMode} onClick={() => switchView(true)}>
            <Icon name="layers" size={16} />
            Flood forecast <small>DEMO</small>
          </button>
          <button aria-pressed={!riskMode} onClick={() => switchView(false)}>
            Live map
          </button>
        </div>
        {riskMode ? (
          <div className="map-search risk-location study-area-switch" aria-label="Study area">
            <button aria-pressed={selectedArea === "nepal"} onClick={() => chooseStudyArea("nepal")}>
              <span className="study-area-index">01 / NEPAL PILOT</span>
              <strong>Kathmandu Valley</strong>
            </button>
            <button aria-pressed={selectedArea === "indore"} onClick={() => chooseStudyArea("indore")}>
              <span className="study-area-index">02 / INDIA PILOT</span>
              <strong>Vijay Nagar</strong>
            </button>
          </div>
        ) : (
          <div className="map-search">
            <form onSubmit={searchPlaces}>
              <Icon name="search" />
              <input
                aria-label="Search cities and places"
                placeholder="Search a city, road or place"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                minLength={3}
                maxLength={160}
                required
              />
              <IconButton
                icon={searchLoading ? "clock" : "search"}
                label="Search places"
                type="submit"
                disabled={searchLoading}
              />
            </form>
            {(results.length > 0 || searchError) && (
              <div className="search-results">
                <div className="search-results-heading">
                  <span>LOCATION SEARCH</span>
                  <IconButton
                    icon="close"
                    label="Close search results"
                    onClick={() => {
                      setResults([]);
                      setSearchError("");
                    }}
                  />
                </div>
                {searchError && <p role="alert">{searchError}</p>}
                {results.map((r, i) => (
                  <div className="search-result" key={i}>
                    <strong>
                      {r.properties.name ||
                        r.properties.street ||
                        "Map location"}
                    </strong>
                    <p>
                      {[
                        r.properties.street,
                        r.properties.city,
                        r.properties.country,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                    <div>
                      <button onClick={() => chooseResult(r, "area")}>
                        Explore area
                      </button>
                      <button onClick={() => chooseResult(r, "start")}>
                        Set start
                      </button>
                      <button onClick={() => chooseResult(r, "end")}>
                        Set destination
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        {riskMode && selectedArea === "nepal" && (
          <section className="pilot-story" aria-label="Nepal pilot introduction">
            <span className="pilot-story-kicker"><i /> NEPAL / KATHMANDU VALLEY</span>
            <h2>Know the road before the water arrives.</h2>
            <p>Real mapped streets. A clearly simulated monsoon scenario, explored in 30, 60 and 90 minutes.</p>
            <div className="pilot-locator">
              <svg viewBox="0 0 300 130" role="img" aria-label="Nepal outline with Kathmandu pilot location">
                <path d={nepalOutlinePath} />
                <circle className="pilot-locator-halo" cx={pilotX} cy={pilotY} r="12" />
                <circle className="pilot-locator-point" cx={pilotX} cy={pilotY} r="4" />
                <text x={pilotX + 11} y={pilotY - 6}>KATHMANDU PILOT</text>
              </svg>
              <span>NEPAL COUNTRY OUTLINE · NATURAL EARTH</span>
            </div>
            <div className="pilot-story-bottom">
              <span><strong>{risk.snapshot?.summary.total ?? "—"}</strong> mapped road segments</span>
              <button onClick={() => setHorizon(horizon === 90 ? 0 : 90)}>
                {horizon === 90 ? "Return to now" : "Explore +90 min"} <span aria-hidden="true">↗</span>
              </button>
            </div>
          </section>
        )}
        <div className="map-toolbar">
          <IconButton
            icon="plus"
            label="Zoom in"
            onClick={() => map.current?.zoom(1)}
          />
          <IconButton
            icon="minus"
            label="Zoom out"
            onClick={() => map.current?.zoom(-1)}
          />
          <span />
          <IconButton icon="locate" label="Use my location" onClick={locate} />
          <IconButton
            icon="expand"
            label={
              riskMode ? "Fit risk study area" : "Fit route or selected points"
            }
            disabled={!riskMode && !routes && !(start && end)}
            onClick={() => (riskMode ? requestAreaFit() : map.current?.fit())}
          />
          <IconButton
            icon="refresh"
            label="Reset map to Kathmandu"
            onClick={() => map.current?.reset()}
          />
          <span />
          <IconButton
            icon="layers"
            label="Map layers"
            aria-expanded={layersOpen}
            onClick={() => setLayersOpen(!layersOpen)}
          />
        </div>
        {layersOpen && (
          <div className="layer-panel">
            <PanelHeading title="Map layers" />
            <label>
              <input
                type="checkbox"
                checked={onlineTiles}
                onChange={(e) => setOnlineTiles(e.target.checked)}
              />
              Online street basemap
            </label>
            {riskMode ? (
              <p className="body-copy">
                The coloured road layer is bundled locally. An online basemap is
                optional. All risk inputs are simulated; official closures are
                unverified.
              </p>
            ) : (
              <>
                <label>
                  <input
                    type="checkbox"
                    checked={layers.reports}
                    onChange={(e) =>
                      setLayers({ ...layers, reports: e.target.checked })
                    }
                  />
                  Local observations
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={layers.places}
                    onChange={(e) =>
                      setLayers({ ...layers, places: e.target.checked })
                    }
                  />
                  Loaded hospitals
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!!radar}
                    disabled={radarLoading}
                    onChange={radarToggle}
                  />
                  Rain radar {radarLoading ? "· loading" : ""}
                </label>
                <p className="source-line">
                  {radar
                    ? "RainViewer · " + radarTime + " · coverage varies"
                    : "Radar is precipitation, not flood depth."}
                </p>
                <div className="section-rule" />
                <span className="source-line">
                  Live flood risk and official closures are not connected.
                </span>
              </>
            )}
          </div>
        )}
        <div className="workspace-tools">
          <IconButton
            icon="panel"
            label={collapsed ? "Show area briefing" : "Hide area briefing"}
            aria-pressed={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          />
          <IconButton
            icon="expand"
            label={presentation ? "Exit expanded map" : "Expand map workspace"}
            aria-pressed={presentation}
            onClick={() => setPresentation(!presentation)}
          />
          <button aria-label="How to use" onClick={() => setModal("guide")}>
            <Icon name="info" size={16} />
            <span>How to use</span>
          </button>
        </div>
        {panel !== "overview" && (
          <aside
            className="inspector context-panel mobile-active"
            aria-label="Contextual information"
          >
            <SheetHandle expanded={expanded} onChange={setExpanded} />
            <IconButton
              className="panel-close"
              icon="close"
              label="Close information panel"
              onClick={() => {
                setPanel("overview");
                setExpanded(false);
              }}
            />
            <div className="panel-scroll">{inspector}</div>
          </aside>
        )}
        {riskMode ? (
          <>
            <RiskLegend />
            <RiskTimeline
              snapshot={risk.snapshot}
              horizon={horizon}
              onChange={setHorizon}
              loading={risk.loading}
              error={risk.error}
              onRetry={() => setRiskRefresh((n) => n + 1)}
            />
          </>
        ) : (
          <>
            <div className="map-legend">
              <span>
                <i className="legend-route" />
                Selected route
              </span>
              <span>
                <i className="legend-observation" />
                Observation
              </span>
              <span className="flood-unknown">Flood risk: unknown</span>
            </div>
            <section
              className="map-timeline"
              aria-label="Local weather timeline"
            >
              <div className="timeline-heading">
                <div>
                  <Icon name="rain" size={17} />
                  <strong>Precipitation outlook</strong>
                  <span>Next 12 hours</span>
                </div>
                <button
                  aria-label="Weather details"
                  onClick={() => showPanel("weather")}
                >
                  Weather details <Icon name="chevron" size={15} />
                </button>
              </div>
              <Forecast {...weatherProps} compact />
            </section>
          </>
        )}
        {pick && (
          <div className="pick-banner" role="status">
            <Icon name="pin" />
            <span>
              Select{" "}
              {pick === "report"
                ? "the incident location"
                : pick === "start"
                  ? "starting point A"
                  : "destination B"}{" "}
              on the map
            </span>
            <button onClick={() => setPick(null)}>Cancel</button>
          </div>
        )}
      </main>
      <footer className="advisory-bar">
        <Icon name="shield" size={16} />
        <span>
          <strong>
            {riskMode
              ? "Demo data · not a live flood prediction."
              : "Advisory prototype."}
          </strong>{" "}
          Follow official emergency instructions and never enter moving flood
          water.
        </span>
        <button onClick={() => setModal("status")}>Data & limitations</button>
      </footer>
      {riskMode ? (
        <nav className="mobile-nav" aria-label="Mobile actions">
          <button
            onClick={() => {
              setPanel("overview");
              setExpanded(false);
            }}
          >
            <Icon name="map" />
            Map
          </button>
          <button
            onClick={() => {
              setPanel("overview");
              setExpanded(true);
            }}
          >
            <Icon name="layers" />
            Roads
          </button>
          <button onClick={() => showPanel("risk-route")}>
            <Icon name="route" />
            Route
          </button>
          <button onClick={() => switchView(false)}>
            <Icon name="rain" />
            Live map
          </button>
          <button onClick={() => setModal("status")}>
            <Icon name="info" />
            Status
          </button>
        </nav>
      ) : (
        <nav className="mobile-nav" aria-label="Mobile actions">
          {(
            [
              ["overview", "map", "Map"],
              ["route", "route", "Route"],
              ["weather", "rain", "Weather"],
              ["reports", "pin", "Reports"],
            ] as const
          ).map(([p, i, label]) => (
            <button
              key={p}
              className={panel === p ? "active" : ""}
              onClick={() => {
                setPanel(p);
                setExpanded(p !== "overview");
              }}
            >
              <Icon name={i} />
              {label}
            </button>
          ))}
          <button onClick={() => chooseOnMap("report")}>
            <Icon name="plus" />
            Report
          </button>
        </nav>
      )}
      {toast && (
        <div className="toast" role="status">
          <Icon name="info" size={18} />
          <span>{toast}</span>
          <IconButton
            icon="close"
            label="Dismiss notification"
            onClick={() => setToast("")}
          />
        </div>
      )}
      {reportPoint && (
        <Modal
          title="Report an observation"
          onClose={() => !reportBusy && setReportPoint(null)}
        >
          <p className="body-copy">
            Submit only what you personally observed. Reports are stored on this
            computer and start unreviewed.
          </p>
          <p className="report-location mono">
            <Icon name="pin" size={16} />
            {coords(reportPoint)}
          </p>
          <form className="report-form" onSubmit={submitReport}>
            <label>
              Incident category
              <select name="category">
                <option>Waterlogging</option>
                <option>Blocked drain</option>
                <option>Road obstruction</option>
              </select>
            </label>
            <label>
              Observed severity
              <select name="severity">
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
              </select>
            </label>
            <label>
              What did you observe?
              <textarea
                name="note"
                minLength={5}
                maxLength={500}
                rows={4}
                required
                placeholder="Describe the conditions and location."
              />
            </label>
            <label className="consent">
              <input type="checkbox" name="observed" required />I personally
              observed this incident and agree to save this report locally.
            </label>
            {reportError && <Notice role="alert">{reportError}</Notice>}
            {!can("observation:create") && (
              <Notice role="alert">
                Your role ({authUser?.role}) cannot submit observations.
                Requires reporter role or higher.
              </Notice>
            )}
            <Button
              variant="primary"
              type="submit"
              disabled={reportBusy || !can("observation:create")}
            >
              {reportBusy ? "Saving…" : "Submit observation"}
            </Button>
          </form>
        </Modal>
      )}
      {modal === "status" && (
        <Modal
          title="System status & data coverage"
          onClose={() => setModal(null)}
          wide
        >
          <div className="status-intro">
            <Brand />
            <span className="neutral-badge">Interface 0.5 · Phase 03</span>
          </div>
          <div className="status-list">
            {[
              [
                "API connection",
                health
                  ? "Responding · backend " + health.version
                  : healthError || "Checking…",
              ],
              [
                "Mode",
                riskMode
                  ? "Demo data · simulated risk inputs"
                  : "Live sources · flood risk unavailable",
              ],
              [
                "Local observations",
                reportsError ||
                  (reportsLoaded
                    ? "Read successfully · JSON storage on this computer"
                    : "Checking local storage…"),
              ],
              [
                "Weather provider",
                weather
                  ? "Open-Meteo · " + weather.timezone
                  : weatherError || "Awaiting local forecast",
              ],
              [
                "Last weather retrieval",
                weatherLast
                  ? stamp(weatherLast) + " UTC"
                  : "No successful retrieval yet",
              ],
              [
                "Map source",
                "OpenStreetMap · bundled study-area roads, optional online tiles",
              ],
              ["Road routing", "OSRM driving routes · no live traffic"],
              [
                "Risk backend",
                risk.health?.status === "ok"
                  ? `FastAPI ${risk.health.version} · responding`
                  : risk.error || "Not checked in this mode",
              ],
              [
                "Risk snapshot database",
                risk.health
                  ? `${risk.health.database.engine} · ${risk.health.database.status}`
                  : "Not checked",
              ],
              [
                "Bundled road seed",
                risk.health
                  ? `${risk.health.seed.segments} segments · ${risk.health.seed.status}`
                  : "Not checked",
              ],
              [
                "Forecast horizons",
                "Now, +30, +60, +90 minutes · simulated inputs",
              ],
              [
                "Flood-aware routing",
                risk.health?.routing?.ready
                  ? `NetworkX · ready · ${risk.health.routing.scenarioClosures} scenario closures`
                  : "Checking routing backend",
              ],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <Notice>{DISCLAIMER}</Notice>
          <p className="body-copy">
            Weather and local observations cannot establish that a road is safe.
            No measured flood depth, validated 30–90 minute flood forecast,
            shelter capacity or official road status is available in this live
            workspace.
          </p>
          <div className="two-actions">
            <Button
              icon="refresh"
              onClick={() => {
                refreshStatus();
                setRefresh((n) => n + 1);
                setRiskRefresh((n) => n + 1);
              }}
            >
              Retry connections
            </Button>
            <a
              className="button secondary"
              href={API_BASE ? `${API_BASE}/classic` : "/classic"}
            >
              Previous interface
            </a>
          </div>
        </Modal>
      )}
      {modal === "demo" && (
        <Modal title="Forecast demonstration" onClose={() => setModal(null)}>
          <PanelHeading
            label="PHASE 03 · CONNECTED"
            title="A forecast you can inspect"
          />
          <p className="body-copy">
            The FastAPI backend calculates four road-risk snapshots from the PRD
            weights and stores them in SQLite. Road geometry is real; all five
            risk inputs and scenario times are simulated.
          </p>
          <ol className="guide-list">
            <li>Open Flood forecast.</li>
            <li>Select Now, +30, +60 or +90 minutes.</li>
            <li>Select a road to inspect its score and input contributions.</li>
            <li>Open Find a safer route and try Forecast detour.</li>
            <li>Compare horizons or simulate a closure to reroute.</li>
          </ol>
          <Notice>
            Forecast playback, incident-driven updates and official closures are
            later phases. Graph routing and simulated closures now work locally.
            The current scenario does not describe a real flood.
          </Notice>
          <Button
            variant="primary"
            onClick={() => {
              setModal(null);
              switchView(true);
            }}
          >
            Open flood forecast
          </Button>
        </Modal>
      )}
      {modal === "guide" && (
        <Modal
          title="A quick guide to JalRakshak"
          onClose={() => setModal(null)}
        >
          {riskMode ? (
            <ol className="guide-list">
              <li>
                <strong>Read the mode label</strong>
                <p>
                  This map uses real road geometry with simulated conditions. It
                  is not a live flood prediction.
                </p>
              </li>
              <li>
                <strong>Choose a forecast</strong>
                <p>
                  Select Now, +30, +60 or +90 minutes. The backend returns a new
                  road-risk snapshot.
                </p>
              </li>
              <li>
                <strong>Inspect a road</strong>
                <p>
                  Tap a coloured segment or search the road list. Read its
                  score, confidence and factor contributions.
                </p>
              </li>
              <li>
                <strong>Check unknown roads</strong>
                <p>
                  Dashed roads are missing required inputs; they are not
                  classified as low risk.
                </p>
              </li>
              <li>
                <strong>Compare routes</strong>
                <p>
                  Open Find a safer route, choose two mapped points or try
                  Forecast detour. Change horizons or simulate a closure to
                  recalculate. Live map keeps ordinary driving routes separate.
                </p>
              </li>
            </ol>
          ) : (
            <ol className="guide-list">
              <li>
                <strong>Choose your area</strong>
                <p>
                  Search for a city or pan the map. Weather updates for the map
                  centre.
                </p>
              </li>
              <li>
                <strong>Select your journey</strong>
                <p>
                  Choose A and B through search results or by clicking the map.
                </p>
              </li>
              <li>
                <strong>Compare road options</strong>
                <p>
                  Read the route's travel estimate, sampled forecast and local
                  observations. Flood conditions remain unverified.
                </p>
              </li>
              <li>
                <strong>Inspect the weather</strong>
                <p>
                  Select an hour in the timeline to see the precipitation amount
                  and chance of rain.
                </p>
              </li>
              <li>
                <strong>Share an observation</strong>
                <p>
                  Mark a location and describe an actual incident. It remains
                  unreviewed until local review.
                </p>
              </li>
            </ol>
          )}
          <Button
            variant="primary"
            icon="route"
            onClick={() => {
              setModal(null);
              if (riskMode) {
                setPanel("overview");
                setExpanded(true);
              } else showPanel("route");
            }}
          >
            {riskMode ? "Inspect roads" : "Open route planner"}
          </Button>
        </Modal>
      )}
    </div>
  );
}
