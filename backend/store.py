"""Versioned SQLite snapshot cache. Local citizen-report JSON is never touched."""
import hashlib
from contextlib import contextmanager
import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from .engine import HORIZONS, evaluate, snapshot, validate_config
from .models import Snapshot, Detail
from .routing import Router


class Store:
    def __init__(self, data_dir: Path, database: Path):
        names = ("roads.geojson", "scenario-inputs.json", "model.json", "routing.json")
        raw = [(data_dir / name).read_bytes() for name in names]
        self.roads, self.scenario, self.config, self.routing_config = [json.loads(content) for content in raw]
        validate_config(self.config)
        self.revision = hashlib.sha256(b"phase03-engine-v1" + b"".join(raw)).hexdigest()[:16]
        self.router = Router(self.roads, self.routing_config)
        self.database = database
        self.features = {feature["id"]: feature for feature in self.roads["features"]}
        if len(self.features) != len(self.roads["features"]) or not self.features:
            raise ValueError("Road seed must have unique nonempty segment IDs.")
        if set(self.scenario["assignments"]) != set(self.features):
            raise ValueError("Scenario assignments must match the road seed exactly.")
        database.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as conn:
            conn.execute("CREATE TABLE IF NOT EXISTS demo_closures (segment_id TEXT PRIMARY KEY, created_at TEXT NOT NULL)")
            conn.execute("CREATE TABLE IF NOT EXISTS closure_revision (id INTEGER PRIMARY KEY CHECK(id=1), value INTEGER NOT NULL)")
            conn.execute("INSERT OR IGNORE INTO closure_revision VALUES (1,0)")
            conn.execute("CREATE TABLE IF NOT EXISTS snapshots (revision TEXT, mode TEXT, horizon INTEGER, payload TEXT NOT NULL, PRIMARY KEY(revision,mode,horizon))")
            for mode in ("demo", "live"):
                for horizon in HORIZONS:
                    result = snapshot(self.roads, self.scenario, self.config, horizon, mode, self.revision)
                    # Validate cached payloads against the same public response schema.
                    Snapshot.model_validate(result)
                    conn.execute("INSERT OR REPLACE INTO snapshots VALUES (?,?,?,?)", (self.revision, mode, horizon, json.dumps(result, separators=(",", ":"))))
            conn.execute("DELETE FROM snapshots WHERE revision != ?", (self.revision,))

    @contextmanager
    def connect(self):
        connection = sqlite3.connect(self.database, timeout=5)
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def get_snapshot(self, mode, horizon):
        with self.connect() as conn:
            conn.execute("BEGIN")
            row = conn.execute("SELECT payload FROM snapshots WHERE revision=? AND mode=? AND horizon=?", (self.revision, mode, horizon)).fetchone()
            epoch = conn.execute("SELECT value FROM closure_revision WHERE id=1").fetchone()[0]
            closures = {r[0] for r in conn.execute("SELECT segment_id FROM demo_closures")} if mode == "demo" else set()
        if row is None:
            raise KeyError("Snapshot not found")
        result = json.loads(row[0])
        result["revision"] = self.revision + (f"-c{epoch}" if mode == "demo" else "")
        for feature in result["features"]:
            feature["properties"]["closureSource"] = None
            if feature["id"] in closures:
                feature["properties"].update(roadStatus="closed", closureSource="Simulated local closure · not an official road order")
        result["fetchedAt"] = datetime.now(timezone.utc).isoformat()
        return result

    def get_detail(self, segment_id, mode, horizon):
        feature = self.features.get(segment_id)
        if feature is None:
            raise KeyError("Segment not found")
        current = self.get_snapshot(mode, horizon)
        _, factors = evaluate(feature, horizon, mode, self.scenario, self.config)
        scored = next(f for f in current["features"] if f["id"] == segment_id)
        trend = []
        for h in HORIZONS:
            snap = self.get_snapshot(mode, h)
            road = next(f for f in snap["features"] if f["id"] == segment_id)
            trend.append(dict(horizonMinutes=h, score=road["properties"]["score"], level=road["properties"]["level"], validAt=snap["validAt"]))
        return Detail.model_validate(dict(revision=current["revision"], mode=mode, horizonMinutes=horizon,
                    issuedAt=current["issuedAt"], validAt=current["validAt"], syntheticInputs=current["syntheticInputs"],
                    feature=scored, factors=factors, trend=trend, notice=current["notice"]))

    def set_closure(self, segment_id, status, expected_revision):
        if segment_id not in self.features:
            raise KeyError("Segment not found")
        with self.connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            epoch = conn.execute("SELECT value FROM closure_revision WHERE id=1").fetchone()[0]
            if expected_revision != f"{self.revision}-c{epoch}":
                raise ValueError("The road state changed. Refresh the map before changing a closure.")
            if status == "closed":
                changed = conn.execute("INSERT OR IGNORE INTO demo_closures VALUES (?,?)", (segment_id, datetime.now(timezone.utc).isoformat())).rowcount
            else:
                changed = conn.execute("DELETE FROM demo_closures WHERE segment_id=?", (segment_id,)).rowcount
            if changed:
                epoch += 1
                conn.execute("UPDATE closure_revision SET value=? WHERE id=1", (epoch,))
        return dict(segmentId=segment_id, status=status, revision=f"{self.revision}-c{epoch}", syntheticInputs=True,
                    notice="Scenario closure only. Removing it restores unverified status, not confirmed open access.")

    def health(self):
        with self.connect() as conn:
            count = conn.execute("SELECT count(*) FROM snapshots WHERE revision=?", (self.revision,)).fetchone()[0]
            ok = conn.execute("PRAGMA quick_check").fetchone()[0] == "ok" and count == 8
            epoch = conn.execute("SELECT value FROM closure_revision WHERE id=1").fetchone()[0]
            closed = conn.execute("SELECT count(*) FROM demo_closures").fetchone()[0]
        return dict(status="ok" if ok else "degraded", version="0.5.0", service="FastAPI road-risk and routing service",
                    database={"engine": "SQLite", "status": "ok" if ok else "degraded"},
                    seed={"status": "ready", "revision": f"{self.revision}-c{epoch}", "segments": len(self.features), "area": self.roads["area"]["name"]},
                    horizons=list(HORIZONS), demoReady=ok, liveRiskReady=False, model=self.config,
                    routing={"ready": ok, "engine": "NetworkX", "scenarioClosures": closed, "policy": self.routing_config["penalties"]})
