from typing import Literal
from pydantic import BaseModel, Field

Mode = Literal["demo", "live"]
AreaId = Literal["indore", "nepal"]
RiskLevel = Literal["low", "moderate", "high", "severe", "unknown"]


class Confidence(BaseModel):
    level: Literal["low", "medium", "high"]
    reason: str


class Geometry(BaseModel):
    type: Literal["LineString"] = "LineString"
    coordinates: list[list[float]]


class Properties(BaseModel):
    id: str
    name: str
    osmWayId: str
    highway: str
    lengthM: float
    score: int | None = Field(ge=0, le=100)
    level: RiskLevel
    confidence: Confidence
    roadStatus: Literal["unverified", "closed"] = "unverified"
    closureSource: str | None = None
    reason: str


class Feature(BaseModel):
    type: Literal["Feature"] = "Feature"
    id: str
    geometry: Geometry
    properties: Properties


class Area(BaseModel):
    id: str
    name: str
    bounds: list[float]
    center: dict[str, float]
    source: str
    licence: str
    extractedAt: str


class Snapshot(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    revision: str
    mode: Mode
    horizonMinutes: int
    issuedAt: str | None
    validAt: str | None
    fetchedAt: str
    scenarioLabel: str | None
    syntheticInputs: bool
    area: Area
    summary: dict[str, int]
    modelVersion: str
    notice: str
    features: list[Feature]


class Factor(BaseModel):
    key: str
    label: str
    weight: float
    normalizedValue: float | None
    contribution: float | None
    source: str
    rawValue: float | None = None
    unit: str | None = None


class Trend(BaseModel):
    horizonMinutes: int
    score: int | None
    level: RiskLevel
    validAt: str | None


class Detail(BaseModel):
    revision: str
    mode: Mode
    horizonMinutes: int
    issuedAt: str | None
    validAt: str | None
    syntheticInputs: bool
    feature: Feature
    factors: list[Factor]
    trend: list[Trend]
    notice: str


class RoutePoint(BaseModel):
    lat: float = Field(ge=-85, le=85, allow_inf_nan=False, strict=True)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False, strict=True)


class RouteRequest(BaseModel):
    start: RoutePoint
    end: RoutePoint
    horizon: Literal[0, 30, 60, 90] = 0
    mode: Mode = "demo"
    area: AreaId = "indore"
    revision: str = Field(min_length=1, max_length=80)


class ClosureRequest(BaseModel):
    status: Literal["closed", "unverified"]
    revision: str = Field(min_length=1, max_length=80)


class RouteStep(BaseModel):
    segmentId: str
    name: str
    distanceM: float
    score: int
    level: RiskLevel


class RouteOption(BaseModel):
    id: str
    label: str
    geometry: Geometry
    distanceM: float
    durationSeconds: None = None
    weightedCost: float
    meanRisk: float
    maxRisk: int
    exposureM: dict[str, float]
    segmentIds: list[str]
    steps: list[RouteStep]


class SnappedPoint(BaseModel):
    requested: RoutePoint
    snapped: RoutePoint
    distanceM: float
    segmentId: str
    name: str


class RouteResult(BaseModel):
    status: Literal["ok", "no_acceptable_route", "unavailable"]
    reasonCode: str
    reason: str
    revision: str
    mode: Mode
    horizonMinutes: int
    syntheticInputs: bool
    validAt: str | None
    request: dict
    routes: list[RouteOption]
    recommendedId: str | None
    endpoints: dict[str, SnappedPoint]
    excluded: dict[str, int]
    avoided: list[dict]
    baseline: dict | None
    policy: dict
    confidence: Confidence
    notice: str
