import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from .engine import HORIZONS
from .models import Snapshot, Detail, Mode, AreaId, RouteRequest, RouteResult, ClosureRequest
from .store import Store

ROOT = Path(__file__).resolve().parents[1]


def create_app(database: Path | None = None, data_dir: Path | None = None):
    @asynccontextmanager
    async def lifespan(app):
        base = data_dir or ROOT / "backend/data"
        data_root = Path(os.environ.get("JAL_DATA_DIR", str(ROOT / ".local")))
        indore_db = database or Path(os.environ.get("JAL_RISK_DB", str(data_root / "risk.sqlite3")))
        app.state.store = Store(base, indore_db)
        app.state.stores = {"indore": app.state.store}
        if data_dir is None and (base / "nepal/roads.geojson").is_file():
            nepal_database = indore_db.parent / "risk-nepal.sqlite3"
            app.state.stores["nepal"] = Store(base / "nepal", nepal_database)
        yield

    app = FastAPI(title="JalRakshak road-risk API", version="0.5.0", lifespan=lifespan,
                  description="Phase 03: actual OSM roads, simulated risk and backend graph routing; no live flood prediction or official closures.")

    @app.middleware("http")
    async def no_cache(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    @app.exception_handler(HTTPException)
    async def friendly_error(request, exc):
        return JSONResponse(status_code=exc.status_code, content={"error": exc.detail})

    def check_horizon(horizon):
        if horizon not in HORIZONS:
            raise HTTPException(422, "Horizon must be 0, 30, 60 or 90 minutes.")

    def selected_store(request: Request, area: AreaId):
        store = request.app.state.stores.get(area)
        if store is None:
            raise HTTPException(404, "This study area is unavailable.")
        return store

    @app.get("/api/health")
    def health(request: Request, area: AreaId = "indore"):
        return selected_store(request, area).health()

    @app.get("/api/routing-config")
    def routing_config(request: Request, area: AreaId = "indore"):
        return selected_store(request, area).routing_config

    @app.post("/api/routes", response_model=RouteResult)
    def routes(body: RouteRequest, request: Request):
        store = selected_store(request, body.area)
        snapshot = store.get_snapshot(body.mode, body.horizon)
        if snapshot["revision"] != body.revision:
            raise HTTPException(409, "The road state changed. Refresh the map and recalculate this route.")
        return store.router.route(snapshot, {"start": body.start.model_dump(), "end": body.end.model_dump()})

    @app.patch("/api/segments/{segment_id}/status")
    def closure(segment_id: str, body: ClosureRequest, request: Request, area: AreaId = "indore"):
        try:
            return selected_store(request, area).set_closure(segment_id, body.status, body.revision)
        except KeyError:
            raise HTTPException(404, "This road segment is not in the loaded area.")
        except ValueError as error:
            raise HTTPException(409, str(error))

    @app.get("/api/segments", response_model=Snapshot)
    def segments(request: Request, horizon: int = Query(0), mode: Mode = "demo", area: AreaId = "indore"):
        check_horizon(horizon)
        return selected_store(request, area).get_snapshot(mode, horizon)

    @app.get("/api/segments/{segment_id}", response_model=Detail)
    def detail(segment_id: str, request: Request, horizon: int = Query(0), mode: Mode = "demo", area: AreaId = "indore"):
        check_horizon(horizon)
        try:
            return selected_store(request, area).get_detail(segment_id, mode, horizon)
        except KeyError:
            raise HTTPException(404, "This road segment is not in the loaded area.")

    return app


app = create_app()
