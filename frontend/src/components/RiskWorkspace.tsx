import { useMemo, useState } from "react";
import { Button, Empty, Icon, Notice, PanelHeading } from "./ui";
import {
  HORIZONS,
  LABELS,
  LEVELS,
  RANGES,
  scenarioTime,
  type Horizon,
  type RiskSnapshot,
  type RiskDetail,
  type RiskLevel,
} from "../lib/risk";

export function RiskLegend() {
  return (
    <div className="risk-legend" aria-label="Road risk legend">
      {LEVELS.map((level) => (
        <span key={level} data-risk={level}>
          <i />
          <strong>{LABELS[level]}</strong>
          <small>{RANGES[level]}</small>
        </span>
      ))}
      <span className="closure-legend">
        <i /> <strong>Closed</strong>
        <small>Scenario</small>
      </span>
    </div>
  );
}
export function RiskTimeline({
  snapshot,
  horizon,
  onChange,
  loading,
  error,
  onRetry,
}: {
  snapshot: RiskSnapshot | null;
  horizon: Horizon;
  onChange: (h: Horizon) => void;
  loading: boolean;
  error: string;
  onRetry: () => void;
}) {
  return (
    <section
      className="risk-timeline"
      aria-label="Flood-risk forecast"
      aria-busy={loading}
    >
      <div className="risk-timeline-heading">
        <strong>
          <Icon name="clock" size={17} /> Flood-risk outlook
        </strong>
        <span className="demo-tag">DEMO DATA</span>
        <span className="scenario-time">
          {snapshot
            ? `${scenarioTime(snapshot.validAt)} IST · simulated time`
            : loading
              ? "Loading snapshot…"
              : "Backend unavailable"}
        </span>
      </div>
      <div className="risk-horizons">
        {HORIZONS.map((h) => (
          <button
            key={h}
            aria-pressed={h === horizon}
            onClick={() => onChange(h)}
            aria-label={
              h === 0 ? "Current scenario risk" : `${h} minute flood forecast`
            }
          >
            <span>
              {h === 0 ? "Now" : `+${h}`}
              <small>{h > 0 ? " min" : ""}</small>
            </span>
            {h === horizon && (
              <span className="horizon-status">
                {loading ? "Loading" : error ? "Unavailable" : "Selected"}
              </span>
            )}
          </button>
        ))}
      </div>
      {error && (
        <div className="risk-inline-error" role="alert">
          <span>{error}</span>
          <button onClick={onRetry}>Retry</button>
        </div>
      )}
    </section>
  );
}

export function RiskBriefing({
  snapshot,
  areaName,
  error,
  loading,
  onRoad,
  onRetry,
}: {
  snapshot: RiskSnapshot | null;
  areaName: string;
  error: string;
  loading: boolean;
  onRoad: (id: string) => void;
  onRetry: () => void;
}) {
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState<RiskLevel | "all">("all");
  const roads = useMemo(() => {
    const rank = { severe: 0, high: 1, moderate: 2, unknown: 3, low: 4 };
    return (snapshot?.features || [])
      .filter(
        (f) =>
          (filter === "all" || f.properties.level === filter) &&
          `${f.properties.name} ${f.id}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      )
      .sort(
        (a, b) =>
          rank[a.properties.level] - rank[b.properties.level] ||
          a.properties.name.localeCompare(b.properties.name),
      );
  }, [snapshot, query, filter]);
  return (
    <>
      <PanelHeading label="FLOOD-RISK STUDY AREA" title={snapshot?.area.name || areaName} />
      <div className="demo-explanation">
        <span className="demo-tag">DEMO DATA</span>
        <p>
          Real roads. Simulated conditions.
          <br />
          This is not a live flood forecast.
        </p>
      </div>
      {loading ? (
        <Empty icon="layers" title="Loading road risks">
          Fetching the selected forecast from the risk backend.
        </Empty>
      ) : error ? (
        <Notice role="alert">
          {error}
          <Button onClick={onRetry}>Retry backend</Button>
        </Notice>
      ) : (
        snapshot && (
          <>
            <div className="risk-overview-metric">
              <strong className="mono">
                {snapshot.summary.high + snapshot.summary.severe}
              </strong>
              <span>
                roads at high or severe risk
                <br />
                <small>
                  in this simulated{" "}
                  {snapshot.horizonMinutes === 0
                    ? "current"
                    : `+${snapshot.horizonMinutes} min`}{" "}
                  snapshot
                </small>
              </span>
            </div>
            <div className="risk-distribution" aria-label="Risk distribution">
              {LEVELS.map((level) => (
                <span
                  key={level}
                  data-risk={level}
                  style={{ flex: snapshot.summary[level] }}
                  title={`${LABELS[level]}: ${snapshot.summary[level]}`}
                />
              ))}
            </div>
            <div className="risk-counts">
              {LEVELS.map((level) => (
                <button
                  key={level}
                  aria-pressed={filter === level}
                  data-risk={level}
                  onClick={() => setFilter(filter === level ? "all" : level)}
                >
                  <i />
                  {LABELS[level]}
                  <strong className="mono">{snapshot.summary[level]}</strong>
                </button>
              ))}
            </div>
            <p className="source-line">
              {snapshot.summary.total.toLocaleString()} OSM road segments ·{" "}
              {snapshot.summary.unknown} unassessed
              <br />
              Scenario: 15 July 2026, {scenarioTime(snapshot.validAt)} IST
              <br />
              Low confidence · unvalidated model
            </p>
            <div className="section-rule" />
            <label className="road-search-label">
              Inspect a road
              <input
                aria-label="Find a mapped road"
                placeholder="Road name or segment ID"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="road-list-heading">
              <span>
                {filter === "all" ? "All risk levels" : LABELS[filter]} ·{" "}
                {roads.length} roads
              </span>
              {filter !== "all" && (
                <button onClick={() => setFilter("all")}>Clear filter</button>
              )}
            </div>
            <div className="risk-road-list">
              {roads.slice(0, 20).map((f) => (
                <button key={f.id} onClick={() => onRoad(f.id)}>
                  <span>
                    <strong>{f.properties.name}</strong>
                    <small>
                      {f.properties.lengthM.toFixed(0)} m · OSM{" "}
                      {f.properties.osmWayId}
                    </small>
                  </span>
                  <span className="risk-value" data-risk={f.properties.level}>
                    {f.properties.score ?? "—"}
                    <small>{LABELS[f.properties.level]}</small>
                  </span>
                </button>
              ))}
              {!roads.length && (
                <p className="body-copy">No road matches this filter.</p>
              )}
            </div>
            {roads.length > 20 && (
              <p className="source-line">
                Showing 20 roads. Search or select a coloured road on the map to
                inspect it.
              </p>
            )}
          </>
        )
      )}
    </>
  );
}

export function RoadInspector({
  detail,
  error,
  onRetry,
  onHorizon,
  onStart,
  onEnd,
  onClosure,
  closureBusy,
  closureError,
  onRoute,
}: {
  detail: RiskDetail | null;
  error: string;
  onRetry: () => void;
  onHorizon: (h: Horizon) => void;
  onStart: () => void;
  onEnd: () => void;
  onClosure: () => void;
  closureBusy: boolean;
  closureError: string;
  onRoute: () => void;
}) {
  if (error)
    return (
      <>
        <PanelHeading title="Road details unavailable" />
        <Notice role="alert">
          {error}
          <Button onClick={onRetry}>Retry</Button>
        </Notice>
      </>
    );
  if (!detail)
    return (
      <Empty icon="layers" title="Loading road intelligence">
        Retrieving this road's factors for the selected forecast.
      </Empty>
    );
  const p = detail.feature.properties;
  return (
    <>
      <PanelHeading label="ROAD INTELLIGENCE · DEMO" title={p.name} />
      <p className="source-line">
        OSM way {p.osmWayId} · {Math.round(p.lengthM)} m<br />
        Simulated {scenarioTime(detail.validAt)} IST ·{" "}
        {detail.horizonMinutes === 0
          ? "Now"
          : `+${detail.horizonMinutes} minutes`}
      </p>
      <div className="road-routing-actions">
        <div className="two-actions">
          <Button onClick={onStart}>Start here</Button>
          <Button onClick={onEnd}>Destination here</Button>
        </div>
        {p.roadStatus === "closed" && (
          <Notice>
            <strong>Closed in this scenario</strong>
            <br />
            {p.closureSource}. Excluded from all recommended routes.
          </Notice>
        )}
        <Button onClick={onClosure} disabled={closureBusy}>
          {closureBusy
            ? "Saving closure…"
            : p.roadStatus === "closed"
              ? "Remove scenario closure"
              : "Simulate road closure"}
        </Button>
        <button className="text-button" onClick={onRoute}>
          Return to route planner
        </button>
        {closureError && (
          <Notice role="alert">
            {closureError}
            <Button onClick={onRetry}>Refresh road state</Button>
          </Notice>
        )}
      </div>
      <div className="road-risk-score" data-risk={p.level}>
        <strong className="mono">
          {p.score ?? "—"}
          <small>{p.score == null ? "" : " /100"}</small>
        </strong>
        <span>{LABELS[p.level]} risk</span>
      </div>
      <p className="body-copy">{p.reason}</p>
      <p className="source-line">
        A model score, not a probability of flooding.
      </p>
      <div className="road-confidence">
        <strong>
          {p.confidence.level[0].toUpperCase() + p.confidence.level.slice(1)}{" "}
          confidence
        </strong>
        <p>{p.confidence.reason}</p>
      </div>
      <h3 className="risk-subheading">What contributes to this score?</h3>
      <div className="risk-factors">
        {detail.factors.map((f) => (
          <div key={f.key}>
            <div>
              <strong>{f.label}</strong>
              <span className="mono">
                {f.contribution == null
                  ? "Unknown"
                  : `${f.contribution.toFixed(1)} pts`}
              </span>
            </div>
            <div className="factor-track">
              <span style={{ width: `${f.contribution ?? 0}%` }} />
            </div>
            <small>
              {Math.round(f.weight * 100)}% weight ·{" "}
              {f.normalizedValue == null
                ? "Input unavailable"
                : `${f.normalizedValue.toFixed(1)}/100 input`}
              {f.rawValue != null ? ` · ${f.rawValue} ${f.unit}` : ""}
            </small>
          </div>
        ))}
      </div>
      <h3 className="risk-subheading">This road over 90 minutes</h3>
      <div className="road-trend">
        {detail.trend.map((t) => (
          <button
            key={t.horizonMinutes}
            data-risk={t.level}
            aria-pressed={t.horizonMinutes === detail.horizonMinutes}
            onClick={() => onHorizon(t.horizonMinutes)}
          >
            <small>
              {t.horizonMinutes === 0 ? "Now" : `+${t.horizonMinutes}m`}
            </small>
            <strong className="mono">{t.score ?? "—"}</strong>
            <span>{LABELS[t.level]}</span>
          </button>
        ))}
      </div>
      <Notice>
        All risk inputs here are simulated. Road access and official closures
        are unverified. Scenario closures are stored locally and override the
        risk score when calculating routes.
      </Notice>
      <a
        className="source-line"
        href={`https://www.openstreetmap.org/way/${p.osmWayId}`}
        target="_blank"
        rel="noreferrer"
      >
        View actual road source
      </a>
    </>
  );
}
