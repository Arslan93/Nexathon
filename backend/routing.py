"""Directed OSM graph routing against one immutable risk/closure snapshot.

Severe, unknown and closed segments are removed before path search. Junctions
use OSM IDs, never coordinate intersections. Returned geometry is traversed
road geometry only; an unsafe distance baseline never has a drawable path.
"""
import math
import networkx as nx


def meters(a, b):
    rad = math.pi / 180
    h = math.sin((b[1] - a[1]) * rad / 2) ** 2 + math.cos(a[1] * rad) * math.cos(b[1] * rad) * math.sin((b[0] - a[0]) * rad / 2) ** 2
    return 12742000 * math.asin(min(1, math.sqrt(h)))


def direction(tags):
    access = next((tags[k] for k in ("motorcar", "motor_vehicle", "vehicle", "access") if k in tags), "yes")
    if access not in ("yes", "permissive", "designated") or any(k.endswith(":conditional") for k in tags):
        return None
    one = tags.get("oneway", "yes" if tags.get("junction") == "roundabout" else "no")
    return {"yes": 1, "1": 1, "true": 1, "-1": -1, "no": 0, "0": 0, "false": 0}.get(one)


def blocked(properties):
    if properties["roadStatus"] == "closed":
        return "closed"
    if properties["level"] in ("severe", "unknown"):
        return properties["level"]
    return None


def project(point, coords):
    """Nearest position along a short polyline, with cumulative metre offset."""
    scale = math.cos(math.radians(point[1]))
    best = None
    walked = 0
    for a, b in zip(coords, coords[1:]):
        dx, dy = (b[0] - a[0]) * scale, b[1] - a[1]
        den = dx * dx + dy * dy
        t = max(0, min(1, (((point[0] - a[0]) * scale) * dx + (point[1] - a[1]) * dy) / den)) if den else 0
        projected = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]
        length = meters(a, b)
        candidate = (meters(point, projected), walked + t * length, projected)
        if best is None or candidate[0] < best[0]:
            best = candidate
        walked += length
    return best


def slice_line(coords, cumulative, begin, end, a, b):
    return [a] + [p for p, d in zip(coords[1:-1], cumulative[1:-1]) if begin + .001 < d < end - .001] + [b]


class Router:
    def __init__(self, roads, config):
        penalties = config["penalties"]
        if set(penalties) != {"low", "moderate", "high"} or not 1 <= penalties["low"] < penalties["moderate"] < penalties["high"] or not 0 < config["maxSnapM"] <= 100:
            raise ValueError("Invalid routing penalty or snap configuration.")
        self.config = config
        self.bounds = roads["area"]["bounds"]
        self.roads = {}
        for feature in roads["features"]:
            p = feature["properties"]
            if "fromNode" not in p or "toNode" not in p:
                raise ValueError("Routing requires preserved OSM endpoint node IDs.")
            coords = feature["geometry"]["coordinates"]
            cumulative = [0.0]
            for a, b in zip(coords, coords[1:]):
                cumulative.append(cumulative[-1] + meters(a, b))
            self.roads[feature["id"]] = dict(feature=feature, direction=direction(p.get("routingTags", {})), cumulative=cumulative, length=cumulative[-1])

    def snap(self, point, properties):
        candidates = []
        for key, road in self.roads.items():
            if road["direction"] is None:
                continue
            distance, offset, p = project(point, road["feature"]["geometry"]["coordinates"])
            candidates.append(dict(id=key, distance=distance, offset=offset, point=p))
        if not candidates:
            return None
        nearest = min(c["distance"] for c in candidates)
        tied = [c for c in candidates if c["distance"] <= nearest + .05]
        # Only a shared OSM endpoint permits switching touching edges. Equal
        # coordinates on an overpass are not an intersection. Ambiguity with
        # an excluded edge is rejected conservatively rather than snapping away.
        nodes = []
        for c in tied:
            road = self.roads[c["id"]]
            p = road["feature"]["properties"]
            nodes.append(p["fromNode"] if c["offset"] < .01 else p["toNode"] if road["length"] - c["offset"] < .01 else None)
        blocked_candidates = [c for c in tied if blocked(properties[c["id"]])]
        if blocked_candidates and (None in nodes or len(set(nodes)) != 1):
            return min(blocked_candidates, key=lambda c: (c["distance"], c["id"]))
        return min(tied, key=lambda c: (bool(blocked(properties[c["id"]])), c["distance"], c["id"]))

    def graph(self, properties, snaps):
        graph = nx.MultiDiGraph()
        anchors = {}
        for label, snap in snaps.items():
            road = self.roads[snap["id"]]
            p = road["feature"]["properties"]
            if snap["offset"] < .01:
                snap["node"] = p["fromNode"]
            elif road["length"] - snap["offset"] < .01:
                snap["node"] = p["toNode"]
            else:
                snap["node"] = "snap:" + label
                anchors.setdefault(snap["id"], []).append((snap["offset"], snap["node"], snap["point"]))
        for key, road in self.roads.items():
            if road["direction"] is None:
                continue
            feature = road["feature"]
            p, coords = feature["properties"], feature["geometry"]["coordinates"]
            cuts = [(0, p["fromNode"], coords[0]), *anchors.get(key, []), (road["length"], p["toNode"], coords[-1])]
            cuts.sort(key=lambda c: c[0])
            for index, (a, b) in enumerate(zip(cuts, cuts[1:])):
                length = b[0] - a[0]
                if length <= .001:
                    continue
                shape = slice_line(coords, road["cumulative"], a[0], b[0], a[2], b[2])
                score = properties[key]
                attrs = dict(segmentId=key, properties=score, length=length,
                             cost=length * self.config["penalties"].get(score["level"], 1))
                if road["direction"] in (0, 1):
                    graph.add_edge(a[1], b[1], key=f"{key}:{index}:f", geometry=shape, **attrs)
                if road["direction"] in (0, -1):
                    graph.add_edge(b[1], a[1], key=f"{key}:{index}:r", geometry=list(reversed(shape)), **attrs)
        return graph

    @staticmethod
    def path(graph, start, end, weight):
        try:
            nodes = nx.dijkstra_path(graph, start, end, weight=weight)
        except (nx.NetworkXNoPath, nx.NodeNotFound):
            return None
        return [min(graph[u][v].values(), key=lambda e: (e[weight], e["segmentId"])) for u, v in zip(nodes, nodes[1:])]

    @staticmethod
    def option(path, key, label):
        coordinates, steps = [], []
        exposure = dict(low=0.0, moderate=0.0, high=0.0)
        length, cost, total_risk = 0, 0, 0
        for edge in path:
            p = edge["properties"]
            assert not blocked(p)
            coordinates.extend(edge["geometry"] if not coordinates else edge["geometry"][1:])
            length += edge["length"]
            cost += edge["cost"]
            total_risk += edge["length"] * p["score"]
            exposure[p["level"]] += edge["length"]
            step = dict(segmentId=edge["segmentId"], name=p["name"], distanceM=round(edge["length"], 1), score=p["score"], level=p["level"])
            if steps and steps[-1]["segmentId"] == step["segmentId"]:
                steps[-1]["distanceM"] = round(steps[-1]["distanceM"] + step["distanceM"], 1)
            else:
                steps.append(step)
        return dict(id=key, label=label, geometry={"type": "LineString", "coordinates": coordinates},
                    distanceM=round(length, 1), durationSeconds=None, weightedCost=round(cost, 1),
                    meanRisk=round(total_risk / length, 1), maxRisk=max(e["properties"]["score"] for e in path),
                    exposureM={k: round(v, 1) for k, v in exposure.items()},
                    segmentIds=[s["segmentId"] for s in steps], steps=steps)

    def route(self, snapshot, request):
        properties = {f["id"]: f["properties"] for f in snapshot["features"]}
        excluded = {key: sum(blocked(p) == key for p in properties.values()) for key in ("closed", "severe", "unknown")}
        result = dict(status="no_acceptable_route", reasonCode="disconnected", reason="No acceptable connected route exists in the loaded network after exclusions. No hazardous fallback is shown.",
                      revision=snapshot["revision"], mode=snapshot["mode"], horizonMinutes=snapshot["horizonMinutes"],
                      syntheticInputs=snapshot["syntheticInputs"], validAt=snapshot["validAt"], request=request,
                      routes=[], recommendedId=None, endpoints={}, excluded=excluded, avoided=[], baseline=None,
                      policy={"penalties": self.config["penalties"], "excludedLevels": ["severe", "unknown"], "closedRoadsBlocked": True, "maxSnapM": self.config["maxSnapM"]},
                      confidence={"level": "low", "reason": "Synthetic risk and closure inputs; incomplete OSM network and no validated field conditions."},
                      notice="Scenario recommendation only, not a guarantee of safety. OSM one-way/access tags are respected; turn restrictions, flood depth and live access are not validated. Endpoint connectors are unassessed. Travel time is unavailable. Follow official emergency instructions.")
        if snapshot["mode"] != "demo":
            return {**result, "status": "unavailable", "reasonCode": "live_risk_unavailable", "reason": "Live street-risk and closure evidence are unavailable. No route is claimed to be safer."}
        snaps = {}
        for label in ("start", "end"):
            point = request[label]
            if not self.bounds[0] <= point["lng"] <= self.bounds[2] or not self.bounds[1] <= point["lat"] <= self.bounds[3]:
                return {**result, "reasonCode": "outside_coverage", "reason": f"The {label} is outside the bundled {snapshot['area'].get('name', 'study area')} routing area. Choose both endpoints inside the study area."}
            snap = self.snap([point["lng"], point["lat"]], properties)
            if snap is None or snap["distance"] > self.config["maxSnapM"]:
                return {**result, "reasonCode": "too_far_from_road", "reason": f"The {label} is not within {self.config['maxSnapM']} metres of a routable road. Select a mapped road."}
            snaps[label] = snap
            result["endpoints"][label] = dict(requested=point, snapped={"lng": snap["point"][0], "lat": snap["point"][1]}, distanceM=round(snap["distance"], 1), segmentId=snap["id"], name=properties[snap["id"]]["name"])
            reason = blocked(properties[snap["id"]])
            if reason:
                result["avoided"].append(dict(segmentId=snap["id"], name=properties[snap["id"]]["name"], reason=reason))
                description = "road closed in this scenario" if reason == "closed" else f"road with {reason} risk"
                return {**result, "reasonCode": "endpoint_" + reason, "reason": f"The {label} lies on a {description}. It cannot be used at this horizon. Select another endpoint; the app will not jump across the excluded road."}
        if meters(snaps["start"]["point"], snaps["end"]["point"]) < 5:
            return {**result, "reasonCode": "same_point", "reason": "Choose road endpoints at least five metres apart."}
        graph = self.graph(properties, snaps)
        start, end = snaps["start"]["node"], snaps["end"]["node"]
        baseline = self.path(graph, start, end, "length")
        if baseline:
            seen = set()
            for edge in baseline:
                reason = blocked(edge["properties"])
                if reason and edge["segmentId"] not in seen:
                    result["avoided"].append(dict(segmentId=edge["segmentId"], name=edge["properties"]["name"], reason=reason))
                    seen.add(edge["segmentId"])
            result["baseline"] = dict(distanceM=round(sum(e["length"] for e in baseline), 1), excludedSegments=len(seen), label="Distance-only reference, not a recommended path")
        eligible = nx.subgraph_view(graph, filter_edge=lambda u, v, k: not blocked(graph[u][v][k]["properties"]))
        recommended = self.path(eligible, start, end, "cost")
        if not recommended:
            return result
        result["routes"] = [self.option(recommended, "recommended", "Risk-weighted recommendation")]
        shortest = self.path(eligible, start, end, "length")
        if shortest and [e["segmentId"] for e in shortest] != [e["segmentId"] for e in recommended]:
            result["routes"].append(self.option(shortest, "shorter", "Shortest eligible alternative"))
        result.update(status="ok", reasonCode="route_found", recommendedId="recommended",
                      reason="Severe, closed and unknown roads are excluded. The recommendation minimizes distance with 3× moderate-risk and 10× high-risk penalties.")
        return result
