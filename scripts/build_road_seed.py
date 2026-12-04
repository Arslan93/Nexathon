"""Convert the bounded OSM extract into reproducible street segments and DEMO inputs."""
import hashlib
import argparse
import json
import math
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--area", choices=("indore", "nepal"), default="indore")
selected = parser.parse_args().area
AREAS = {
    "indore": dict(folder="", prefix="indore", bounds=[75.887, 22.743, 75.910, 22.763],
                   id="indore-vijay-nagar", name="Vijay Nagar, Indore", center={"lat": 22.753, "lng": 75.8985}),
    "nepal": dict(folder="nepal", prefix="nepal", bounds=[85.310, 27.693, 85.325, 27.706],
                  id="nepal-kathmandu", name="Kathmandu Valley, Nepal", center={"lat": 27.6995, "lng": 85.3175}),
}
area_config = AREAS[selected]
DATA = ROOT / "backend/data" / area_config["folder"]
source = DATA / f'{area_config["prefix"]}-roads-source.osm'
raw_source = DATA / f'{area_config["prefix"]}-osm-source.xml'
raw = raw_source if raw_source.exists() else source
tree = ET.parse(raw).getroot()
bounds = area_config["bounds"]
nodes = {n.attrib["id"]: [float(n.attrib["lon"]), float(n.attrib["lat"])] for n in tree.findall("node")}
ways = []
allowed = {"primary", "secondary", "tertiary", "residential", "unclassified", "living_street", "service", "primary_link", "secondary_link", "tertiary_link"}
for way in tree.findall("way"):
    tags = {t.attrib["k"]: t.attrib["v"] for t in way.findall("tag")}
    refs = [n.attrib["ref"] for n in way.findall("nd")]
    if tags.get("highway") in allowed and tags.get("area") != "yes" and tags.get("access") != "private" and all(n in nodes for n in refs):
        ways.append((way.attrib["id"], refs, tags))
ways.sort(key=lambda w: int(w[0]))
waterways = []
if selected == "nepal":
    for way in tree.findall("way"):
        tags = {t.attrib["k"]: t.attrib["v"] for t in way.findall("tag")}
        refs = [n.attrib["ref"] for n in way.findall("nd")]
        if tags.get("waterway") == "river" and len(refs) >= 2 and all(n in nodes for n in refs):
            waterways.append((way.attrib["id"], refs, tags))
usage = Counter(n for _, refs, _ in ways for n in set(refs))


def inside(p):
    return bounds[0] <= p[0] <= bounds[2] and bounds[1] <= p[1] <= bounds[3]


def distance(a, b):
    rad = math.pi / 180
    h = math.sin((b[1] - a[1]) * rad / 2) ** 2 + math.cos(a[1] * rad) * math.cos(b[1] * rad) * math.sin((b[0] - a[0]) * rad / 2) ** 2
    return 12742000 * math.asin(min(1, math.sqrt(h)))


features = []
for way_id, refs, tags in ways:
    current = []
    length = 0
    for i, ref in enumerate(refs):
        if not inside(nodes[ref]):
            current, length = [], 0
            continue
        if current:
            length += distance(nodes[current[-1]], nodes[ref])
        current.append(ref)
        if len(current) >= 2 and (usage[ref] > 1 or length >= 160 or i == len(refs) - 1 or not inside(nodes[refs[i + 1]])):
            if length >= 4:
                identifier = f"osm-{way_id}-{current[0]}-{ref}"
                features.append(dict(type="Feature", id=identifier,
                    geometry={"type": "LineString", "coordinates": [nodes[n] for n in current]},
                    properties={"id": identifier, "name": tags.get("name:en") or tags.get("name") or tags["highway"].replace("_", " ").capitalize() + " road",
                                "osmWayId": way_id, "highway": tags["highway"], "lengthM": round(length, 1),
                                "fromNode": current[0], "toNode": ref, "routingTags": {k: v for k, v in tags.items() if k in {"oneway", "junction", "access", "vehicle", "motor_vehicle", "motorcar", "service", "oneway:conditional", "access:conditional", "motor_vehicle:conditional", "motorcar:conditional"}}}))
            current, length = [ref], 0

# Preserve only public road geometry and relevant tags, excluding unrelated POIs/user metadata.
if raw != source:
    trimmed = ET.Element("osm", version="0.6", copyright="OpenStreetMap contributors", license="https://opendatacommons.org/licenses/odbl/1-0/")
    for ref in sorted({n for _, refs, _ in ways + waterways for n in refs}, key=int):
        ET.SubElement(trimmed, "node", id=ref, lon=str(nodes[ref][0]), lat=str(nodes[ref][1]))
    for way_id, refs, tags in ways + waterways:
        way = ET.SubElement(trimmed, "way", id=way_id)
        for ref in refs:
            ET.SubElement(way, "nd", ref=ref)
        for key in ("highway", "waterway", "name", "name:en", "area", "access", "oneway", "junction", "vehicle", "motor_vehicle", "motorcar", "service", "oneway:conditional", "access:conditional", "motor_vehicle:conditional", "motorcar:conditional"):
            if key in tags:
                ET.SubElement(way, "tag", k=key, v=tags[key])
    ET.ElementTree(trimmed).write(source, encoding="utf-8", xml_declaration=True)

existing = DATA / "roads.geojson"
extracted = json.loads(existing.read_text())["area"]["extractedAt"] if existing.exists() else datetime.now(timezone.utc).isoformat()
area = dict(id=area_config["id"], name=area_config["name"], bounds=bounds,
            center=area_config["center"],
            source="https://api.openstreetmap.org/api/0.6/map?bbox=" + ",".join(str(x) for x in bounds),
            licence="https://opendatacommons.org/licenses/odbl/1-0/", extractedAt=extracted)
roads = dict(type="FeatureCollection", area=area, features=features)
existing.write_text(json.dumps(roads, ensure_ascii=False, separators=(",", ":")) + "\n")

# Illustrative spatial zones. They are NOT derived from real terrain or flood-history surveys.
profiles = {
    "ridge": dict(elevation=10, drainage=12, history=5, citizen=0, rainfallMmH=[2, 8, 14, 20]),
    "residential": dict(elevation=55, drainage=65, history=45, citizen=0, rainfallMmH=[2, 12, 26, 38]),
    "basin": dict(elevation=88, drainage=90, history=80, citizen=20, rainfallMmH=[3, 15, 30, 40]),
    "blocked-drain": dict(elevation=95, drainage=100, history=95, citizen=80, rainfallMmH=[2, 18, 32, 40]),
    "data-gap": dict(elevation=55, drainage=None, history=45, citizen=0, rainfallMmH=[2, 12, 26, 38]),
}
assignments = {}
for i, f in enumerate(features):
    coords = f["geometry"]["coordinates"]
    x = (sum(p[0] for p in coords) / len(coords) - bounds[0]) / (bounds[2] - bounds[0])
    y = (sum(p[1] for p in coords) / len(coords) - bounds[1]) / (bounds[3] - bounds[1])
    profile = "ridge" if x > .72 else "residential"
    if .32 < x < .66 and .25 < y < .8:
        profile = "basin"
    if x < .32 and y < .48:
        profile = "blocked-drain"
    assignments[f["id"]] = "data-gap" if i % 47 == 0 else profile
scenario = dict(id="monsoon-buildup-v1", label="Monsoon buildup · illustrative scenario",
                issuedAt="2026-07-15T09:00:00+05:30", synthetic=True,
                notice="All risk factors and timestamps are simulated. Geometry alone is actual OpenStreetMap data. This does not describe a historical or current flood.",
                profiles=profiles, assignments=assignments)
(DATA / "scenario-inputs.json").write_text(json.dumps(scenario, indent=2) + "\n")
if selected == "nepal":
    context = {"type": "FeatureCollection", "features": [
        {"type": "Feature", "geometry": {"type": "LineString", "coordinates": [nodes[n] for n in refs]},
         "properties": {"name": tags.get("name:en") or tags.get("name") or "Mapped river", "osmWayId": way_id}}
        for way_id, refs, tags in waterways
    ]}
    output = ROOT / "frontend/src/data/nepal-context.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(context, ensure_ascii=False, separators=(",", ":")) + "\n")
print(json.dumps({"segments": len(features), "source_sha256": hashlib.sha256(source.read_bytes()).hexdigest(), "profiles": dict(Counter(assignments.values()))}, indent=2))
