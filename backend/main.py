import os
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from .engine import HORIZONS
from .models import Snapshot, Detail, Mode, RouteRequest, RouteResult, ClosureRequest
from .store import Store

ROOT = Path(__file__).resolve().parents[1]


def create_app(database: Path | None = None, data_dir: Path | None = None):
    @asynccontextmanager
    async def lifespan(app):
        app.state.store = Store(data_dir or ROOT / "backend/data", database or Path(os.environ.get("JAL_RISK_DB", str(ROOT / ".local/risk.sqlite3"))))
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

    @app.get("/api/health")
    def health(request: Request):
        return request.app.state.store.health()

    @app.get("/api/routing-config")
    def routing_config(request: Request):
        return request.app.state.store.routing_config

    @app.post("/api/routes", response_model=RouteResult)
    def routes(body: RouteRequest, request: Request):
        store = request.app.state.store
        snapshot = store.get_snapshot(body.mode, body.horizon)
        if snapshot["revision"] != body.revision:
            raise HTTPException(409, "The road state changed. Refresh the map and recalculate this route.")
        return store.router.route(snapshot, {"start": body.start.model_dump(), "end": body.end.model_dump()})

    @app.patch("/api/segments/{segment_id}/status")
    def closure(segment_id: str, body: ClosureRequest, request: Request):
        try:
            return request.app.state.store.set_closure(segment_id, body.status, body.revision)
        except KeyError:
            raise HTTPException(404, "This road segment is not in the loaded area.")
        except ValueError as error:
            raise HTTPException(409, str(error))

    @app.get("/api/segments", response_model=Snapshot)
    def segments(request: Request, horizon: int = Query(0), mode: Mode = "demo"):
        check_horizon(horizon)
        return request.app.state.store.get_snapshot(mode, horizon)

    @app.get("/api/segments/{segment_id}", response_model=Detail)
    def detail(segment_id: str, request: Request, horizon: int = Query(0), mode: Mode = "demo"):
        check_horizon(horizon)
        try:
            return request.app.state.store.get_detail(segment_id, mode, horizon)
        except KeyError:
            raise HTTPException(404, "This road segment is not in the loaded area.")

    return app


app = create_app()
