"""Backend-only, deterministic PRD demonstration model. Never a live-data fallback."""
import math
from datetime import datetime, timedelta

HORIZONS = (0, 30, 60, 90)
LABELS = {
    "rainfall": "Rainfall",
    "elevation": "Elevation exposure",
    "drainage": "Drainage risk",
    "history": "Flood history",
    "citizen": "Reviewed citizen signal",
}


def validate_config(config):
    weights = config["weights"]
    if set(weights) != set(LABELS) or any(not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0 for v in weights.values()):
        raise ValueError("The five model weights must be finite and nonnegative.")
    if not math.isclose(sum(weights.values()), 1):
        raise ValueError("Model weights must sum to one.")
    levels = config["thresholds"]
    if not (0 < levels["moderate"] < levels["high"] < levels["severe"] <= 100):
        raise ValueError("Risk thresholds must be ordered within 0–100.")
    if not math.isfinite(config["rainfallSaturationMmH"]) or config["rainfallSaturationMmH"] <= 0:
        raise ValueError("Rainfall normalization must be positive.")


def level_for(score, config):
    if score is None:
        return "unknown"
    for level in ("severe", "high", "moderate"):
        if score >= config["thresholds"][level]:
            return level
    return "low"


def score_inputs(values, config):
    """Unknown inputs are not zero and weights are never silently renormalized."""
    for value in values.values():
        if value is None:
            continue
        if isinstance(value, bool) or not isinstance(value, (float, int)) or not math.isfinite(value) or not 0 <= value <= 100:
            raise ValueError("Normalized factors must be finite numbers in 0–100.")
    if any(values.get(key) is None for key in LABELS):
        return None
    return min(100, int(sum(values[key] * weight for key, weight in config["weights"].items()) + 0.5))


def evaluate(feature, horizon, mode, scenario, config):
    if horizon not in HORIZONS:
        raise ValueError("Choose a 0, 30, 60 or 90 minute horizon.")
    if mode not in ("demo", "live"):
        raise ValueError("Unknown risk mode.")
    # These profiles are explicitly synthetic, independent of real local observations.
    raw_rain = None
    values = dict.fromkeys(LABELS)
    if mode == "demo":
        profile = scenario["profiles"][scenario["assignments"][feature["id"]]]
        raw_rain = profile["rainfallMmH"][HORIZONS.index(horizon)]
        if raw_rain is not None and (isinstance(raw_rain, bool) or not isinstance(raw_rain, (int, float)) or not math.isfinite(raw_rain) or raw_rain < 0):
            raise ValueError("Scenario rainfall must be a finite, nonnegative amount or unknown.")
        values = {key: profile.get(key) for key in LABELS}
        values["rainfall"] = None if raw_rain is None else min(100, raw_rain / config["rainfallSaturationMmH"] * 100)
    factors = [dict(key=key, label=label, weight=config["weights"][key],
                    normalizedValue=values[key],
                    contribution=None if values[key] is None else round(values[key] * config["weights"][key], 3),
                    source="Unavailable" if values[key] is None else "Simulated scenario input",
                    rawValue=raw_rain if key == "rainfall" else None,
                    unit="mm/h" if key == "rainfall" else None)
               for key, label in LABELS.items()]
    score = score_inputs(values, config)
    level = level_for(score, config)
    missing = [LABELS[key].lower() for key, value in values.items() if value is None]
    if missing:
        reason = "Not assessed: missing " + ", ".join(missing) + "."
    else:
        top = sorted(factors, key=lambda factor: factor["contribution"], reverse=True)[:2]
        reason = "Scenario score driven by " + " and ".join(factor["label"].lower() for factor in top) + "."
    confidence = {"level": "low", "reason": "Scenario inputs are illustrative, not field observations or a validated forecast." if mode == "demo" else "Required street-level observations are unavailable; no live risk score is calculated."}
    properties = {**feature["properties"], "score": score, "level": level, "reason": reason,
                  "confidence": confidence, "roadStatus": "unverified"}
    return {**feature, "properties": properties}, factors


def snapshot(roads, scenario, config, horizon, mode, revision):
    features = [evaluate(feature, horizon, mode, scenario, config)[0] for feature in roads["features"]]
    counts = {level: sum(f["properties"]["level"] == level for f in features) for level in ("low", "moderate", "high", "severe", "unknown")}
    counts["total"] = len(features)
    issued = scenario["issuedAt"] if mode == "demo" else None
    valid = (datetime.fromisoformat(issued) + timedelta(minutes=horizon)).isoformat() if issued else None
    return dict(type="FeatureCollection", revision=revision, mode=mode, horizonMinutes=horizon,
                issuedAt=issued, validAt=valid, fetchedAt="", scenarioLabel=scenario["label"] if mode == "demo" else None,
                syntheticInputs=mode == "demo", area=roads["area"], summary=counts, modelVersion=config["version"],
                notice="DEMO DATA: real OSM street geometry; simulated rainfall, terrain, drainage, history and citizen inputs. Not a live flood prediction." if mode == "demo" else "Live flood risk is unavailable. Weather alone cannot establish street flood conditions. All roads remain unassessed.",
                features=features)
