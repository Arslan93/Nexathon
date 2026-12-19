import { Button, Empty, Notice, PanelHeading, Icon } from "./ui";
import { coords, type Point } from "../lib/api";
import { LABELS, scenarioTime, type RiskSnapshot } from "../lib/risk";
import type { Journey, RoutingConfig, RoutingResult } from "../lib/routing";

export function RiskRoutePlanner({
  start,
  end,
  snapshot,
  result,
  error,
  loading,
  requested,
  selected,
  config,
  closureBusy,
  closureError,
  canCreateClosure = true,
  canRemoveClosure = true,
  onPick,
  onSwap,
  onLocate,
  onCalculate,
  onExample,
  onSelect,
  onRoad,
  onClosure,
  onRefresh,
  onFit,
}: {
  start: Point | null;
  end: Point | null;
  snapshot: RiskSnapshot | null;
  result: RoutingResult | null;
  error: string;
  loading: boolean;
  requested: boolean;
  selected: string;
  config: RoutingConfig | null;
  closureBusy: boolean;
  closureError: string;
  canCreateClosure?: boolean;
  canRemoveClosure?: boolean;
  onPick: (type: "start" | "end") => void;
  onSwap: () => void;
  onLocate: () => void;
  onCalculate: () => void;
  onExample: (journey: Journey) => void;
  onSelect: (id: string) => void;
  onRoad: (id: string) => void;
  onClosure: (id: string, status: "closed" | "unverified") => void;
  onRefresh: () => void;
  onFit: () => void;
}) {
  const route =
    result?.routes.find((r) => r.id === selected) || result?.routes[0];
  const closures =
    snapshot?.features.filter((f) => f.properties.roadStatus === "closed") ||
    [];
  const closureTarget =
    route && route.segmentIds.length > 2
      ? route.segmentIds[Math.floor(route.segmentIds.length / 2)]
      : null;
  return (
    <div className="risk-route-planner">
      <PanelHeading
        label="FLOOD-AWARE ROUTING · DEMO"
        title="Find a safer route"
      />
      <p className="route-sheet-summary">
        {loading || closureBusy
          ? "Recalculating…"
          : route
            ? `${(route.distanceM / 1000).toFixed(2)} km · mean risk ${route.meanRisk}/100 · scenario`
            : result
              ? "No acceptable route · expand for details"
              : "Choose endpoints or try the example"}
      </p>
      <p className="body-copy">
        Within {snapshot?.area.name || "the selected study area"}. Real roads, simulated risk and closures.
      </p>
      <details className="route-setup" open={!result}>
        <summary>
          {result ? "Edit start and destination" : "Choose your journey"}
        </summary>
        <div className="risk-route-inputs">
          {(
            [
              ["start", start, "Starting point A"],
              ["end", end, "Destination B"],
            ] as const
          ).map(([type, point, label]) => (
            <button
              key={type}
              onClick={() => onPick(type)}
              aria-label={`Choose ${label}`}
            >
              <span className="endpoint-letter">
                {type === "start" ? "A" : "B"}
              </span>
              <span>
                <small>{label}</small>
                <strong>
                  {point?.name || (point ? coords(point) : "Choose on the map")}
                </strong>
              </span>
              <Icon name="pin" size={17} />
            </button>
          ))}
        </div>
        <div className="two-actions">
          <Button icon="locate" onClick={onLocate}>
            My location
          </Button>
          <Button icon="swap" onClick={onSwap} disabled={!start || !end}>
            Swap
          </Button>
        </div>
        <Button
          variant="primary"
          icon="route"
          className="full-width"
          onClick={onCalculate}
          disabled={!start || !end || !snapshot || loading || closureBusy}
        >
          {loading ? "Finding a route…" : "Find safer route"}
        </Button>
        <div className="routing-examples">
          {config?.examples.map((e) => (
            <button key={e.id} onClick={() => onExample(e)}>
              <Icon name="play" size={15} />
              Try {e.name.toLowerCase()}
            </button>
          ))}
        </div>
        <p className="source-line">
          Or search a road in the area panel and use its start/destination
          actions. ETA is unavailable.
        </p>
      </details>
      {(error || closureError) && (
        <Notice role="alert">
          {error || closureError}
          <Button onClick={onRefresh}>Refresh map & retry</Button>
        </Notice>
      )}
      {(loading || closureBusy || (requested && !snapshot)) && (
        <Empty
          icon="route"
          title={closureBusy ? "Updating closure" : "Recalculating route"}
        >
          The previous route is hidden until it matches the current forecast and
          closures.
        </Empty>
      )}
      {result && (
        <>
          <div className="routing-context">
            <span>
              {result.horizonMinutes ? `+${result.horizonMinutes} min` : "Now"}{" "}
              · {scenarioTime(result.validAt)} IST
            </span>
            <span>{result.confidence.level} confidence</span>
          </div>
          {result.status !== "ok" ? (
            <div className="no-route" role="status">
              <Icon name="shield" size={28} />
              <h3>No safe route found</h3>
              <p>{result.reason}</p>
              <small>
                No verified refuge data is bundled. This does not mean no route
                exists outside this incomplete study-area graph.
              </small>
            </div>
          ) : (
            <>
              <p className="route-decision" role="status">
                {result.reason}
              </p>
              <div className="risk-route-options">
                {result.routes.map((r) => (
                  <button
                    key={r.id}
                    aria-pressed={r.id === route?.id}
                    onClick={() => onSelect(r.id)}
                  >
                    <span>
                      {r.id === result.recommendedId
                        ? "Recommended · scenario"
                        : r.label}
                    </span>
                    <strong>
                      {(r.distanceM / 1000).toFixed(2)} <small>km</small>
                    </strong>
                    <div>
                      <span>
                        Mean risk <b>{r.meanRisk}/100</b>
                      </span>
                      <span>
                        Peak risk <b>{r.maxRisk}/100</b>
                      </span>
                    </div>
                    <small>
                      {Math.round(r.exposureM.high)} m high risk ·{" "}
                      {Math.round(r.exposureM.moderate)} m moderate
                    </small>
                  </button>
                ))}
              </div>
              <Button icon="expand" onClick={onFit}>
                Fit selected route
              </Button>
              {result.baseline && (
                <p className="source-line">
                  Distance-only reference:{" "}
                  {(result.baseline.distanceM / 1000).toFixed(2)} km;{" "}
                  {result.baseline.excludedSegments} excluded segment(s). The
                  reference path is not displayed.
                </p>
              )}
              <details className="routing-details">
                <summary>
                  Roads on this route ({route?.steps.length || 0})
                </summary>
                {route?.steps.map((step, index) => (
                  <button
                    key={`${step.segmentId}-${index}`}
                    onClick={() => onRoad(step.segmentId)}
                  >
                    <span>
                      {step.name}
                      <small>
                        {Math.round(step.distanceM)} m · {LABELS[step.level]} ·{" "}
                        {step.score}/100
                      </small>
                    </span>
                    <Icon name="info" size={15} />
                  </button>
                ))}
              </details>
              {closureTarget && canCreateClosure && (
                <Button
                  onClick={() => onClosure(closureTarget, "closed")}
                  disabled={closureBusy}
                >
                  Simulate closure on this route
                </Button>
              )}
            </>
          )}
          {result.avoided.length > 0 && (
            <details className="routing-details" open>
              <summary>
                {result.baseline
                  ? "Excluded from the distance-only path"
                  : "Excluded endpoint roads"}{" "}
                ({result.avoided.length})
              </summary>
              {result.avoided.map((r) => (
                <button key={r.segmentId} onClick={() => onRoad(r.segmentId)}>
                  <span>
                    {r.name}
                    <small>
                      {r.reason === "closed"
                        ? "Scenario closure"
                        : `${r.reason} risk`}
                    </small>
                  </span>
                  <Icon name="info" size={15} />
                </button>
              ))}
            </details>
          )}
          <p className="source-line">
            Study-area exclusions: {result.excluded.severe} severe ·{" "}
            {result.excluded.closed} closed · {result.excluded.unknown} unknown.
          </p>
          {Object.entries(result.endpoints).map(([key, p]) => (
            <p key={key} className="source-line">
              {key === "start" ? "A" : "B"}: snapped {p.distanceM.toFixed(1)} m
              to {p.name}. Connection from your chosen point is unassessed.
            </p>
          ))}
          <Notice>{result.notice}</Notice>
        </>
      )}
      {closures.length > 0 && (
        <div className="routing-closures">
          <h3>Scenario closures ({closures.length})</h3>
          <p className="source-line">
            Stored locally; these are not official road orders.
          </p>
          {closures.map((f) => (
            <div key={f.id}>
              <button onClick={() => onRoad(f.id)}>{f.properties.name}</button>
              {canRemoveClosure && (
                <Button
                  disabled={closureBusy}
                  onClick={() => onClosure(f.id, "unverified")}
                >
                  Remove closure
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
