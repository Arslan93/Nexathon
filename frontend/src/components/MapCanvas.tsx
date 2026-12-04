import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { LABELS, type RiskSnapshot } from "../lib/risk";
import type { RoutingResult } from "../lib/routing";
import {
  INITIAL,
  normalize,
  type Point,
  type Routes,
  type Observation,
  type Place,
} from "../lib/api";
export type MapHandle = {
  go: (point: Point, zoom?: number) => void;
  fit: () => void;
  zoom: (delta: number) => void;
  reset: () => void;
  fitArea: (bounds: number[]) => void;
};
type Props = {
  onReady: (handle: MapHandle) => void;
  onMove: (p: Point, zoom: number) => void;
  onPick: (p: Point) => void;
  onEndpoint: (type: "start" | "end", p: Point) => void;
  onError: (message: string) => void;
  start: Point | null;
  end: Point | null;
  routes: Routes | null;
  selected: number;
  reports: Observation[];
  places: Place[];
  layers: { reports: boolean; places: boolean };
  radar: { host: string; path: string } | null;
  onRoute: (id: number) => void;
  onReport: (id: string) => void;
  picking: boolean;
  risk: RiskSnapshot | null;
  riskMode: boolean;
  onlineTiles: boolean;
  selectedRoad: string | null;
  onRoad: (id: string) => void;
  riskRoutes: RoutingResult | null;
  selectedRiskRoute: string;
  onRiskRoute: (id: string) => void;
};
export function MapCanvas(props: Props) {
  const [basemapState, setBasemapState] = useState<
    "off" | "loading" | "ready" | "error"
  >("off");
  const container = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    latest = useRef(props);
  latest.current = props;
  const routeLayer = useRef<L.LayerGroup>(null),
    pointLayer = useRef<L.LayerGroup>(null),
    reportLayer = useRef<L.LayerGroup>(null),
    placeLayer = useRef<L.LayerGroup>(null);
  const floodRouteLayer = useRef<L.LayerGroup | null>(null),
    riskLayer = useRef<L.LayerGroup | null>(null),
    riskRenderer = useRef<L.Renderer | null>(null),
    riskPaths = useRef(new Map<string, L.Polyline>());
  useEffect(() => {
    const m = L.map(container.current!, {
      zoomControl: false,
      worldCopyJump: true,
      minZoom: 2,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      attributionControl: true,
    }).setView([INITIAL.lat, INITIAL.lng], 13);
    map.current = m;
    m.createPane("radar").style.zIndex = "350";
    m.createPane("risk").style.zIndex = "410";
    m.createPane("flood-route").style.zIndex = "430";
    floodRouteLayer.current = L.layerGroup().addTo(m);
    riskRenderer.current = L.canvas({ pane: "risk", padding: 0.5 });
    riskLayer.current = L.layerGroup().addTo(m);
    m.attributionControl.addAttribution(
      'Roads © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</a>',
    );
    routeLayer.current = L.layerGroup().addTo(m);
    pointLayer.current = L.layerGroup().addTo(m);
    reportLayer.current = L.layerGroup().addTo(m);
    placeLayer.current = L.layerGroup().addTo(m);
    m.on("moveend", () => {
      try {
        const raw = m.getCenter(),
          p = normalize(raw);
        if (Math.abs(raw.lng - p.lng) > 1e-6) {
          m.setView([p.lat, p.lng], m.getZoom(), { animate: false });
          return;
        }
        latest.current.onMove(p, m.getZoom());
      } catch {
        latest.current.onError("Explore a location between 85°S and 85°N.");
      }
    });
    m.on("click", (e) => {
      try {
        latest.current.onPick(normalize(e.latlng));
      } catch (error) {
        latest.current.onError((error as Error).message);
      }
    });
    const fit = () => {
      const p = latest.current,
        route = p.riskMode
          ? p.riskRoutes?.routes.find((r) => r.id === p.selectedRiskRoute) ||
            p.riskRoutes?.routes[0]
          : p.routes?.routes.find((r) => r.id === p.selected);
      const workspace = container.current!.parentElement!,
        style = getComputedStyle(workspace),
        size = m.getSize();
      const mobile = size.x <= 760,
        sheet = workspace.querySelector<HTMLElement>(
          ".context-panel.mobile-active",
        );
      const sheetHeight =
        mobile && sheet ? sheet.getBoundingClientRect().height : 0;
      const left = mobile
        ? 30
        : parseFloat(style.getPropertyValue("--left-offset")) + 20;
      const right = mobile
        ? 68
        : parseFloat(style.getPropertyValue("--right-offset")) + 65;
      const options = {
        paddingTopLeft: L.point(left, p.riskMode ? 185 : mobile ? 76 : 125),
        paddingBottomRight: L.point(
          right,
          p.riskMode
            ? mobile
              ? sheetHeight + 165
              : 230
            : mobile
              ? sheetHeight + 15
              : 155,
        ),
        maxZoom: 16,
        animate: false,
      };
      if (route) m.fitBounds(L.geoJSON(route.geometry).getBounds(), options);
      else if (p.start && p.end)
        m.fitBounds(
          [
            [p.start.lat, p.start.lng],
            [p.end.lat, p.end.lng],
          ],
          options,
        );
    };
    latest.current.onReady({
      go: (p, z = 14) =>
        m.setView([p.lat, p.lng], z, {
          animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        }),
      fit,
      zoom: (d) =>
        m.setZoom(m.getZoom() + d, {
          animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        }),
      reset: () =>
        m.setView([INITIAL.lat, INITIAL.lng], 13, {
          animate: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        }),
      fitArea: (bounds) => {
        const workspace = container.current!.parentElement!,
          css = getComputedStyle(workspace),
          mobile = m.getSize().x <= 760;
        const sheet = workspace.querySelector<HTMLElement>(
          ".context-panel.mobile-active",
        );
        const sheetHeight =
          mobile && sheet && getComputedStyle(sheet).display !== "none"
            ? sheet.getBoundingClientRect().height
            : 0;
        m.fitBounds(
          [
            [bounds[1], bounds[0]],
            [bounds[3], bounds[2]],
          ],
          {
            paddingTopLeft: L.point(
              mobile
                ? 20
                : parseFloat(css.getPropertyValue("--left-offset")) + 12,
              mobile ? 126 : 150,
            ),
            paddingBottomRight: L.point(
              mobile
                ? 64
                : parseFloat(css.getPropertyValue("--right-offset")) + 62,
              mobile ? sheetHeight + 165 : 164,
            ),
            maxZoom: 16,
            animate: false,
          },
        );
      },
    });
    const observer = new ResizeObserver(() => m.invalidateSize({ pan: false }));
    observer.observe(container.current!);
    return () => {
      observer.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const m = map.current;
    if (!m || !props.onlineTiles) {
      setBasemapState("off");
      return;
    }
    let cancelled = false;
    let layer: L.MaplibreGL | null = null;
    let timeout: number | undefined;
    const attribution =
      '<a href="https://openfreemap.org/">OpenFreeMap</a> · ' +
      '<a href="https://www.openmaptiles.org/">© OpenMapTiles</a> · ' +
      'Data from <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
    setBasemapState("loading");
    void Promise.all([
      import("@maplibre/maplibre-gl-leaflet"),
      import("maplibre-gl"),
      import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"),
    ])
      .then(([{ maplibreGL }, { setWorkerUrl }, worker]) => {
        if (cancelled) return;
        setWorkerUrl(worker.default);
        layer = maplibreGL({
          style: "https://tiles.openfreemap.org/styles/liberty",
          attributionControl: false,
        }).addTo(m);
        m.attributionControl.addAttribution(attribution);
        const vectorMap = layer.getMaplibreMap();
        let loaded = false;
        vectorMap.on("load", () => {
          if (cancelled) return;
          loaded = true;
          window.clearTimeout(timeout);
          setBasemapState("ready");
        });
        vectorMap.on("error", () => {
          if (cancelled || loaded) return;
          window.clearTimeout(timeout);
          setBasemapState("error");
          latest.current.onError(
            "The online basemap could not load. Check your connection.",
          );
        });
        timeout = window.setTimeout(() => {
          if (cancelled || loaded) return;
          setBasemapState("error");
          latest.current.onError(
            "The online basemap is taking too long. Check your connection.",
          );
        }, 12000);
      })
      .catch(() => {
        if (cancelled) return;
        setBasemapState("error");
        latest.current.onError("The online basemap could not start.");
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      if (layer) {
        layer.remove();
        m.attributionControl.removeAttribution(attribution);
      }
    };
  }, [props.onlineTiles]);
  useEffect(() => {
    const layer = riskLayer.current;
    if (!layer) return;
    if (!props.riskMode || !props.risk) {
      layer.clearLayers();
      riskPaths.current.clear();
      return;
    }
    const css = getComputedStyle(document.documentElement);
    for (const feature of props.risk.features) {
      let path = riskPaths.current.get(feature.id);
      if (!path) {
        path = L.polyline(
          feature.geometry.coordinates.map(
            ([lng, lat]) => [lat, lng] as L.LatLngTuple,
          ),
          {
            renderer: riskRenderer.current!,
            bubblingMouseEvents: false,
            lineCap: "round",
            lineJoin: "round",
          },
        ).addTo(layer);
        path.on("click", (event: L.LeafletMouseEvent) =>
          latest.current.picking
            ? latest.current.onPick(normalize(event.latlng))
            : latest.current.onRoad(feature.id),
        );
        riskPaths.current.set(feature.id, path);
      }
      const p = feature.properties;
      path.setStyle({
        color: css
          .getPropertyValue(
            p.roadStatus === "closed"
              ? "--text"
              : p.level === "unknown"
                ? "--neutral"
                : `--risk-${p.level}`,
          )
          .trim(),
        weight:
          feature.id === props.selectedRoad
            ? 8
            : p.roadStatus === "closed"
              ? 6
              : 3.3,
        opacity: feature.id === props.selectedRoad ? 1 : 0.88,
        dashArray:
          p.roadStatus === "closed"
            ? "2 6"
            : p.level === "unknown"
              ? "4 5"
              : undefined,
      });
      const label = document.createElement("span");
      label.textContent = `${p.name} · ${p.roadStatus === "closed" ? "CLOSED · " : ""}${LABELS[p.level]} · ${p.score ?? "Unknown"}${p.score == null ? "" : "/100"} · DEMO`;
      if (path.getTooltip()) path.setTooltipContent(label);
      else path.bindTooltip(label, { sticky: true });
      if (feature.id === props.selectedRoad) path.bringToFront();
    }
    const observer = new MutationObserver(() => {
      const theme = getComputedStyle(document.documentElement);
      for (const feature of latest.current.risk?.features || []) {
        const level = feature.properties.level;
        riskPaths.current.get(feature.id)?.setStyle({
          color: theme
            .getPropertyValue(
              feature.properties.roadStatus === "closed"
                ? "--text"
                : level === "unknown"
                  ? "--neutral"
                  : `--risk-${level}`,
            )
            .trim(),
        });
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, [props.risk, props.riskMode, props.selectedRoad]);
  useEffect(() => {
    const layer = floodRouteLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (
      !props.riskMode ||
      !props.risk ||
      props.riskRoutes?.revision !== props.risk.revision ||
      props.riskRoutes.horizonMinutes !== props.risk.horizonMinutes
    )
      return;
    const sorted = [...props.riskRoutes.routes].sort(
      (a, b) =>
        Number(a.id === props.selectedRiskRoute) -
        Number(b.id === props.selectedRiskRoute),
    );
    for (const route of sorted) {
      const selected = route.id === props.selectedRiskRoute;
      L.geoJSON(route.geometry, {
        pane: "flood-route",
        interactive: false,
        style: { color: "#071521", weight: selected ? 10 : 7, opacity: 0.95 },
      }).addTo(layer);
      L.geoJSON(route.geometry, {
        pane: "flood-route",
        bubblingMouseEvents: false,
        style: {
          color: selected ? "#38bdf8" : "#bbc9d2",
          weight: selected ? 5 : 3,
          opacity: selected ? 1 : 0.7,
          dashArray: selected ? undefined : "8 6",
          className: selected ? "route-line selected" : "route-line",
        },
      })
        .on("click", (event: L.LeafletMouseEvent) =>
          latest.current.picking
            ? latest.current.onPick(normalize(event.latlng))
            : latest.current.onRiskRoute(route.id),
        )
        .addTo(layer);
    }
  }, [props.riskRoutes, props.risk, props.riskMode, props.selectedRiskRoute]);
  useEffect(() => {
    const layer = pointLayer.current;
    if (!layer) return;
    layer.clearLayers();
    for (const [point, label] of [
      [props.start, "A"],
      [props.end, "B"],
    ] as const) {
      if (!point) continue;
      L.marker([point.lat, point.lng], {
        draggable: true,
        title: `${label}: ${point.name || "Selected point"}`,
        alt: `${label}: ${point.name || "Selected point"}`,
        icon: L.divIcon({
          className: "location-marker",
          html: `<span aria-hidden="true" class="${label === "B" ? "destination" : ""}"></span>`,
          iconSize: [30, 36],
          iconAnchor: [15, 30],
        }),
      })
        .addTo(layer)
        .on("dragend", (e) => {
          try {
            latest.current.onEndpoint(
              label === "A" ? "start" : "end",
              normalize(e.target.getLatLng()),
            );
          } catch (error) {
            e.target.setLatLng([point.lat, point.lng]);
            latest.current.onError((error as Error).message);
          }
        });
    }
  }, [props.start, props.end]);
  useEffect(() => {
    const layer = routeLayer.current;
    if (!layer) return;
    layer.clearLayers();
    const sorted = [...(props.routes?.routes || [])].sort(
      (a, b) =>
        Number(a.id === props.selected) - Number(b.id === props.selected),
    );
    for (const r of sorted) {
      const selected = r.id === props.selected;
      L.geoJSON(r.geometry, {
        interactive: false,
        style: { color: "#071521", weight: selected ? 9 : 6, opacity: 0.85 },
      }).addTo(layer);
      L.geoJSON(r.geometry, {
        style: {
          color: selected ? "#38bdf8" : "#8b9ba9",
          weight: selected ? 5 : 3,
          opacity: selected ? 1 : 0.6,
          className: selected ? "route-line selected" : "route-line",
        },
      })
        .on("click", () => latest.current.onRoute(r.id))
        .addTo(layer);
    }
  }, [props.routes, props.selected]);
  useEffect(() => {
    const layer = reportLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (!props.layers.reports) return;
    for (const report of props.reports.filter(
      (r) => !["resolved", "rejected"].includes(r.status),
    )) {
      const marker = L.marker([report.lat, report.lng], {
        title: `${report.category} · ${report.status}`,
        icon: L.divIcon({
          className: "observation-marker",
          html: `<span>${report.status === "verified" ? "✓" : "!"}</span>`,
          iconSize: [28, 28],
        }),
      });
      marker.addTo(layer).on("click", () => latest.current.onReport(report.id));
    }
  }, [props.reports, props.layers.reports]);
  useEffect(() => {
    const layer = placeLayer.current;
    if (!layer) return;
    layer.clearLayers();
    if (!props.layers.places) return;
    for (const place of props.places)
      L.marker([place.lat, place.lng], {
        title: place.name,
        icon: L.divIcon({
          className: "facility-marker",
          html: "<span>H</span>",
          iconSize: [26, 26],
        }),
      })
        .addTo(layer)
        .on("click", () => latest.current.onEndpoint("end", place));
  }, [props.places, props.layers.places]);
  useEffect(() => {
    const m = map.current;
    if (!m || !props.radar) return;
    const layer = L.tileLayer(
      `${props.radar.host}${props.radar.path}/256/{z}/{x}/{y}/2/1_1.png`,
      {
        pane: "radar",
        opacity: 0.45,
        maxNativeZoom: 7,
        maxZoom: 19,
        attribution: '<a href="https://www.rainviewer.com/">RainViewer</a>',
      },
    ).addTo(m);
    layer.on("tileerror", () =>
      latest.current.onError(
        "Radar coverage is unavailable in part of this view.",
      ),
    );
    return () => {
      layer.remove();
    };
  }, [props.radar]);
  return (
    <>
      <div
        className={`map-canvas ${props.picking ? "picking" : ""} ${props.riskMode && !props.onlineTiles ? "offline-road-map" : ""}`}
        ref={container}
        role="region"
        aria-label="Interactive area map"
      />
      {basemapState === "loading" || basemapState === "error" ? (
        <div className="basemap-status" role="status">
          {basemapState === "loading"
            ? "Loading online map…"
            : "Online map unavailable. Check your connection."}
        </div>
      ) : null}
    </>
  );
}
