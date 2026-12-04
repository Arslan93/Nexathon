import {
  amount,
  forecastHours,
  stamp,
  type Weather as WeatherData,
} from "../lib/api";
import { Icon, Notice, Empty } from "./ui";
type Props = {
  weather: WeatherData | null;
  selected: number;
  onSelect: (index: number) => void;
  error: string;
  loading: boolean;
  zoom: number;
};
export function RainChart({ weather }: { weather: WeatherData | null }) {
  const hours = forecastHours(weather),
    available = hours.filter((h) => h.rain != null),
    max = Math.max(1, ...available.map((h) => h.rain!));
  return (
    <svg
      className="rain-chart"
      viewBox="0 0 260 72"
      role="img"
      aria-label={
        available.length
          ? `Next ${hours.length} hours: maximum hourly precipitation ${amount(Math.max(...available.map((h) => h.rain!)))} millimetres.`
          : "Forecast chart awaiting source data"
      }
    >
      <path
        d="M0 61H260M0 31H260"
        stroke="currentColor"
        opacity=".15"
        strokeDasharray="2 4"
      />
      {hours.map((h, i) => (
        <rect
          key={h.time}
          x={i * 22 + 2}
          y={61 - ((h.rain || 0) / max) * 49}
          width="11"
          height={h.rain == null ? 0 : Math.max(1, (h.rain / max) * 49)}
          rx="1"
          fill="var(--action)"
          opacity={h.rain === 0 ? 0.45 : 0.9}
        />
      ))}
      <text x="0" y="71">
        {hours[0] && stamp(hours[0].time, weather?.timezone)}
      </text>
      <text x="260" y="71" textAnchor="end">
        {hours.at(-1) && stamp(hours.at(-1)!.time, weather?.timezone)}
      </text>
    </svg>
  );
}
export function Forecast({
  weather,
  selected,
  onSelect,
  error,
  loading,
  zoom,
  compact = false,
}: Props & { compact?: boolean }) {
  const hours = forecastHours(weather);
  if (!weather)
    return compact ? (
      <div className="forecast-wait">
        <Icon name="rain" />
        <span>
          {loading
            ? "Loading local forecast…"
            : error ||
              (zoom < 7
                ? "Zoom in to see local weather."
                : "Forecast unavailable.")}
        </span>
      </div>
    ) : (
      <Empty
        icon="rain"
        title={
          loading
            ? "Fetching the forecast"
            : zoom < 7
              ? "Zoom in for local weather"
              : "Weather unavailable"
        }
      >
        {error ||
          "Weather follows the map centre. Missing values are never replaced with zero."}
      </Empty>
    );
  return (
    <>
      <div
        className={`forecast-strip ${compact ? "compact" : ""}`}
        aria-label="Hourly precipitation forecast"
      >
        {hours.map((h, i) => (
          <button
            key={h.time}
            aria-pressed={selected === i}
            onClick={() => onSelect(i)}
          >
            <span className="mono">{stamp(h.time, weather.timezone)}</span>
            <span
              className="rain-tick"
              style={{ height: Math.max(2, Math.min(26, (h.rain || 0) * 4)) }}
            />
            <strong className="mono">
              {amount(h.rain)}
              <small> mm</small>
            </strong>
            {!compact && <small>{h.chance ?? "—"}% chance</small>}
          </button>
        ))}
      </div>
      {!compact && (
        <>
          <p className="source-line">
            Open-Meteo · {weather.timezone}
            <br />
            Model {stamp(weather.current.time, weather.timezone)} · retrieved{" "}
            {stamp(weather.fetchedAt, weather.timezone)}
          </p>
          <Notice>
            {hours.every((h) => h.rain === 0)
              ? "The provider forecasts no precipitation for these hours. Zero rainfall does not establish road safety."
              : "Weather-model estimates. Rain probability is not street-flood probability."}
          </Notice>
        </>
      )}
    </>
  );
}
