import copy
import json
from pathlib import Path
import pytest
from unittest.mock import patch
from fastapi.testclient import TestClient
from backend.engine import score_inputs, level_for, validate_config
from backend.main import create_app

DATA = Path(__file__).resolve().parents[1] / "data"
CONFIG = json.loads((DATA / "model.json").read_text())


@pytest.mark.parametrize("score,level", [(0,"low"),(29,"low"),(30,"moderate"),(59,"moderate"),(60,"high"),(79,"high"),(80,"severe"),(100,"severe"),(None,"unknown")])
def test_prd_thresholds(score, level):
    assert level_for(score, CONFIG) == level


def test_exact_weighted_formula_and_zero():
    values = dict(rainfall=80,elevation=60,drainage=40,history=20,citizen=0)
    assert score_inputs(values, CONFIG) == 53
    assert score_inputs(dict.fromkeys(values, 0), CONFIG) == 0
    assert score_inputs(dict.fromkeys(values, 100), CONFIG) == 100


def test_missing_drainage_is_not_zero_or_reweighted():
    assert score_inputs(dict(rainfall=100,elevation=100,drainage=None,history=100,citizen=100), CONFIG) is None


@pytest.mark.parametrize("value", [-1,101,float("nan"),float("inf"),True])
def test_invalid_factors_rejected(value):
    values = dict.fromkeys(CONFIG["weights"], 0)
    values["rainfall"] = value
    with pytest.raises(ValueError): score_inputs(values, CONFIG)


def test_invalid_weights_rejected():
    config = copy.deepcopy(CONFIG)
    config["weights"]["rainfall"] = .7
    with pytest.raises(ValueError): validate_config(config)


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(database=tmp_path / "risk.sqlite3")) as client:
        yield client


def test_four_forecasts_are_deterministic_backend_results(client):
    results = [client.get(f"/api/segments?horizon={h}").json() for h in (0,30,60,90)]
    assert len({s["revision"] for s in results}) == 1
    assert [s["horizonMinutes"] for s in results] == [0,30,60,90]
    assert all(s["syntheticInputs"] and s["mode"] == "demo" for s in results)
    assert results[0]["summary"]["severe"] == 0
    assert results[-1]["summary"]["severe"] > results[2]["summary"]["severe"] > 0
    assert all(s["summary"]["unknown"] > 0 for s in results)
    assert len({s["validAt"] for s in results}) == 4
    again = client.get('/api/segments?horizon=90').json()
    assert again["features"] == results[-1]["features"]
    for snapshot in results:
        assert sum(snapshot["summary"][level] for level in ("low","moderate","high","severe","unknown")) == len(snapshot["features"])
        for feature in snapshot["features"]:
            assert feature["properties"]["level"] == level_for(feature["properties"]["score"], CONFIG)


def test_live_data_never_uses_synthetic_factors(client):
    result = client.get('/api/segments?mode=live&horizon=90').json()
    assert not result["syntheticInputs"] and result["validAt"] is None
    assert all(f["properties"]["score"] is None and f["properties"]["level"] == "unknown" for f in result["features"])
    identifier = result["features"][0]["id"]
    detail = client.get(f'/api/segments/{identifier}?mode=live&horizon=90').json()
    assert all(f["normalizedValue"] is None for f in detail["factors"])


def test_detail_matches_map_and_contributions(client):
    snapshot = client.get('/api/segments?horizon=60').json()
    feature = next(f for f in snapshot["features"] if f["properties"]["level"] == "severe")
    result = client.get(f'/api/segments/{feature["id"]}?horizon=60').json()
    assert result["feature"] == feature
    assert result["revision"] == snapshot["revision"]
    assert abs(sum(f["contribution"] for f in result["factors"]) - feature["properties"]["score"]) <= .5
    assert len(result["trend"]) == 4
    assert result["trend"][2]["score"] == feature["properties"]["score"]
    assert result["feature"]["properties"]["confidence"]["level"] == "low"


@pytest.mark.parametrize("path,status", [("/api/segments?horizon=15",422),("/api/segments?horizon=abc",422),("/api/segments?mode=fiction",422),("/api/segments/not-a-road",404)])
def test_invalid_requests(client, path, status):
    assert client.get(path).status_code == status


def test_seed_coordinates_and_health(client):
    health = client.get('/api/health').json()
    assert health["database"]["status"] == "ok" and health["seed"]["status"] == "ready"
    assert health["demoReady"] and not health["liveRiskReady"]
    result = client.get('/api/segments').json()
    ids = [f["id"] for f in result["features"]]
    assert len(ids) == len(set(ids)) == health["seed"]["segments"]
    west,south,east,north = result["area"]["bounds"]
    assert all(west <= x <= east and south <= y <= north for f in result["features"] for x,y in f["geometry"]["coordinates"])


def test_restarting_preserves_snapshot_revision_and_scores(tmp_path):
    db = tmp_path / 'risk.sqlite3'
    with TestClient(create_app(database=db)) as first:
        before = first.get('/api/segments?horizon=90').json()
    with TestClient(create_app(database=db)) as second:
        after = second.get('/api/segments?horizon=90').json()
    assert before["revision"] == after["revision"]
    assert before["features"] == after["features"]


def test_risk_service_runs_with_network_connections_blocked(tmp_path):
    with patch('socket.socket.connect', side_effect=AssertionError('Unexpected network connection')):
        with TestClient(create_app(database=tmp_path / 'offline.sqlite3')) as offline:
            for horizon in (0,30,60,90):
                response = offline.get(f'/api/segments?horizon={horizon}')
                assert response.status_code == 200
                assert response.json()['summary']['total'] > 0
