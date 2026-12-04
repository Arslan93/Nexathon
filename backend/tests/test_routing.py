import copy
import json
from pathlib import Path
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient
from backend.main import create_app
from backend.routing import Router

DATA = Path(__file__).resolve().parents[1] / "data"
CONFIG = json.loads((DATA / "routing.json").read_text())


def fixture(level="severe", closed=False, direct_tags=None, detour=True):
    # Two connected paths: A-B-C is shorter; A-D-E-C is lower-risk.
    points={"A":[75.9,22.75],"B":[75.901,22.75],"C":[75.902,22.75],"D":[75.9,22.751],"E":[75.902,22.751]}
    features=[]
    for identifier,u,v,risk in [("ab","A","B","low"),("bc","B","C",level)]+([("ad","A","D","low"),("de","D","E","low"),("ec","E","C","low")] if detour else []):
        props=dict(id=identifier,name=identifier,osmWayId="1",highway="residential",lengthM=100,fromNode=u,toNode=v,routingTags=direct_tags or {},level=risk,score={"low":10,"moderate":45,"high":70,"severe":85,"unknown":None}[risk],roadStatus="closed" if closed and identifier=="bc" else "unverified")
        features.append(dict(id=identifier,type="Feature",geometry={"type":"LineString","coordinates":[points[u],points[v]]},properties=props))
    roads={"area":{"bounds":[75.89,22.74,75.92,22.76]},"features":features}
    snapshot={**roads,"revision":"test-c0","mode":"demo","horizonMinutes":90,"syntheticInputs":True,"validAt":"2026-07-15T10:30:00+05:30"}
    request={"start":{"lng":points['A'][0],"lat":points['A'][1]},"end":{"lng":points['C'][0],"lat":points['C'][1]}}
    return Router(roads,CONFIG),snapshot,request


@pytest.mark.parametrize('level,closed,reason',[('severe',False,'severe'),('low',True,'closed'),('unknown',False,'unknown')])
def test_excluded_edges_never_returned(level,closed,reason):
    router,snap,req=fixture(level,closed)
    result=router.route(snap,req)
    assert result['status']=='ok'
    assert result['avoided']==[{'segmentId':'bc','name':'bc','reason':reason}]
    assert all('bc' not in r['segmentIds'] for r in result['routes'])
    assert result['routes'][0]['segmentIds']==['ad','de','ec']
    assert 'geometry' not in result['baseline']


def test_risk_penalty_recommends_longer_lower_risk_route_and_eligible_alternative():
    router,snap,req=fixture('high')
    result=router.route(snap,req)
    assert [r['id'] for r in result['routes']]==['recommended','shorter']
    recommended,shorter=result['routes']
    assert recommended['distanceM']>shorter['distanceM']
    assert recommended['weightedCost']<shorter['weightedCost']
    assert recommended['meanRisk']<shorter['meanRisk']
    assert recommended['durationSeconds'] is None


def test_disconnected_never_falls_back_to_hazardous_path():
    router,snap,req=fixture()
    for f in snap['features']:
        if f['id'] in ('ad','bc'): f['properties']['roadStatus']='closed'
    result=router.route(snap,req)
    assert result['status']=='no_acceptable_route' and result['reasonCode']=='disconnected'
    assert result['routes']==[] and result['recommendedId'] is None


@pytest.mark.parametrize('tags,reverse_allowed',[({'oneway':'yes'},False),({'oneway':'-1'},True),({'junction':'roundabout'},False)])
def test_one_way_direction(tags,reverse_allowed):
    router,snap,req=fixture('low',direct_tags=tags,detour=False)
    forward=router.route(snap,req)
    backward=router.route(snap,{'start':req['end'],'end':req['start']})
    assert (backward['status']=='ok')==reverse_allowed
    assert (forward['status']=='ok')!=reverse_allowed


def test_partial_same_edge_follows_geometry_not_full_edge_or_straight_fallback():
    router,snap,req=fixture('low')
    req={'start':{'lng':75.9002,'lat':22.75},'end':{'lng':75.9008,'lat':22.75}}
    route=router.route(snap,req)['routes'][0]
    assert route['segmentIds']==['ab']
    assert 60<route['distanceM']<63
    assert route['geometry']['coordinates'][0]==[75.9002,22.75]
    assert route['geometry']['coordinates'][-1]==[75.9008,22.75]


def test_blocked_endpoint_does_not_snap_to_distant_eligible_road():
    router,snap,req=fixture()
    req['end']={'lng':75.9015,'lat':22.75}
    result=router.route(snap,req)
    assert result['reasonCode']=='endpoint_severe' and not result['routes']


def test_coordinate_crossing_without_shared_osm_node_is_not_connected():
    router,snap,req=fixture('low',detour=False)
    f=copy.deepcopy(snap['features'][-1]);f['properties']['fromNode']='separate-B'
    snap['features'][-1]=f
    router=Router(snap,CONFIG)
    assert router.route(snap,req)['status']=='no_acceptable_route'


def test_snapping_at_an_overpass_does_not_conceal_severe_risk():
    router,snap,req=fixture()
    other=copy.deepcopy(snap['features'][1])
    other['id']='overpass'
    other['properties'].update(id='overpass',fromNode='bridge-a',toNode='bridge-b',level='low',score=10)
    snap['features'].append(other)
    router=Router(snap,CONFIG)
    req['end']={'lat':22.75,'lng':75.9015}
    assert router.route(snap,req)['reasonCode']=='endpoint_severe'


@pytest.mark.parametrize('bad', [{'lat':22.77,'lng':75.9},{'lat':22.755,'lng':75.9}])
def test_outside_or_far_endpoint(bad):
    router,snap,req=fixture('low');req['start']=bad
    assert router.route(snap,req)['status']=='no_acceptable_route'


@pytest.mark.parametrize('tags',[{'motor_vehicle':'no'},{'access':'private'},{'access':'destination'},{'oneway:conditional':'yes @ (Mo-Fr)'}])
def test_restricted_roads_not_used(tags):
    router,snap,req=fixture('low',direct_tags=tags,detour=False)
    assert router.route(snap,req)['routes']==[]


def test_live_mode_never_returns_demo_routes():
    router,snap,req=fixture('low');snap['mode']='live';snap['syntheticInputs']=False
    result=router.route(snap,req)
    assert result['status']=='unavailable' and not result['routes']


def request_for(client,horizon=90):
    snap=client.get(f'/api/segments?horizon={horizon}').json()
    example=client.get('/api/routing-config').json()['examples'][0]
    payload={k:{c:example[k][c] for c in ('lat','lng')} for k in ('start','end')}
    return snap,{**payload,'revision':snap['revision'],'horizon':horizon,'mode':'demo'}


def test_actual_seed_routes_forecast_closure_persistence_and_revision(tmp_path):
    db=tmp_path/'risk.sqlite3'
    with TestClient(create_app(database=db)) as client:
        snap,payload=request_for(client)
        response=client.post('/api/routes',json=payload)
        assert response.status_code==200,response.text
        result=response.json(); assert result['status']=='ok' and len(result['avoided'])==3
        props={f['id']:f['properties'] for f in snap['features']}
        assert all(props[s]['level'] not in ('severe','unknown') for r in result['routes'] for s in r['segmentIds'])
        original=result['routes'][0]['segmentIds']; segment=original[len(original)//2]
        mutation=client.patch(f'/api/segments/{segment}/status',json={'status':'closed','revision':snap['revision']})
        assert mutation.status_code==200
        assert client.post('/api/routes',json=payload).status_code==409
        assert client.patch(f'/api/segments/{segment}/status',json={'status':'unverified','revision':snap['revision']}).status_code==409
        snap2,payload2=request_for(client)
        changed=client.post('/api/routes',json=payload2).json()
        assert changed['revision']==snap2['revision']!=snap['revision']
        assert all(segment not in r['segmentIds'] for r in changed['routes'])
        assert next(f for f in snap2['features'] if f['id']==segment)['properties']['roadStatus']=='closed'
        assert client.get(f'/api/segments/{segment}?mode=live').json()['feature']['properties']['roadStatus']=='unverified'
        now,payload0=request_for(client,0);before=client.post('/api/routes',json=payload0).json()
        assert before['routes'][0]['segmentIds']!=result['routes'][0]['segmentIds']
    with TestClient(create_app(database=db)) as client:
        assert client.get(f'/api/segments/{segment}').json()['feature']['properties']['roadStatus']=='closed'
        snap,payload=request_for(client)
        restored=client.patch(f'/api/segments/{segment}/status',json={'status':'unverified','revision':snap['revision']})
        assert restored.status_code==200
        _,payload=request_for(client)
        assert client.post('/api/routes',json=payload).json()['routes'][0]['segmentIds']==original


def test_route_api_validation_and_offline_execution(tmp_path):
    with patch('socket.socket.connect',side_effect=AssertionError('Network used')):
        with TestClient(create_app(database=tmp_path/'risk.sqlite3')) as client:
            _,payload=request_for(client)
            for h in (0,30,60,90):
                assert client.post('/api/routes',json={**payload,'horizon':h}).json()['status']=='ok'
            assert client.post('/api/routes',json={**payload,'horizon':15}).status_code==422
            assert client.post('/api/routes',json={**payload,'start':{'lat':999,'lng':0}}).status_code==422
            assert client.patch('/api/segments/invalid/status',json={'status':'closed','revision':payload['revision']}).status_code==404


def test_nepal_pilot_has_real_geometry_and_separate_scenario_routes(tmp_path):
    with TestClient(create_app(database=tmp_path/'risk.sqlite3')) as client:
        indore=client.get('/api/segments').json()
        nepal=client.get('/api/segments?area=nepal').json()
        assert indore['area']['id']=='indore-vijay-nagar'
        assert nepal['area']['id']=='nepal-kathmandu'
        assert nepal['summary']['total']==len(nepal['features'])>500
        assert nepal['area']['source'].startswith('https://api.openstreetmap.org/')
        example=client.get('/api/routing-config?area=nepal').json()['examples'][0]
        request={key:{axis:example[key][axis] for axis in ('lat','lng')} for key in ('start','end')}
        for horizon in (0,90):
            snap=client.get(f'/api/segments?area=nepal&horizon={horizon}').json()
            route=client.post('/api/routes',json={**request,'area':'nepal','horizon':horizon,'revision':snap['revision']}).json()
            assert route['status']=='ok' and route['routes'][0]['distanceM']>100
            assert all(seg in {f['id'] for f in snap['features']} for seg in route['routes'][0]['segmentIds'])
        assert client.post('/api/routes',json={**request,'area':'indore','revision':nepal['revision']}).status_code==409
