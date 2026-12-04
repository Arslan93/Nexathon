"""Package the portable Phase 03 runtime/source, excluding reports and environments."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
target = root / "output" / "JalRakshak_Phase03.zip"
if not (root / "frontend/dist/index.html").is_file():
    raise SystemExit("Run npm run build before packaging.")

files = [
    "package.json", "package-lock.json", "server.cjs", "geo.cjs",
    "route-weather.cjs", "map-coordinates.js", "start-windows.bat",
    "README.md", "VIDEO_SCRIPT.md", "index.html", "styles.css",
    "live.css", "live.js", "experience.css", "experience.js", "favicon.svg",
    "frontend/package.json", "frontend/package-lock.json", "frontend/index.html",
    "frontend/tsconfig.json", "frontend/vite.config.ts",
    "scripts/start.cjs", "scripts/setup-backend.cjs", "scripts/test-backend.cjs",
    "scripts/build_road_seed.py", "scripts/package_phase03.py",
    "tests/geo.test.cjs", "tests/server.test.cjs", "tests/route-weather.test.cjs",
    "tests/map-ui.test.cjs", "tests/risk-gateway.test.cjs",
    "output/pdf/JalRakshak_Product_Requirements_Document.pdf",
    "node_modules/leaflet/LICENSE", "node_modules/leaflet/package.json",
]
folders = [
    "backend", "frontend/src", "frontend/public", "frontend/dist",
    "docs", "node_modules/leaflet/dist",
]
excluded_parts = {"__pycache__", ".pytest_cache", ".local", ".venv"}
excluded_names = {".DS_Store", "indore-osm-source.xml", "nepal-osm-source.xml"}
selected = {root / name for name in files}
for folder in folders:
    selected.update(
        p for p in (root / folder).rglob("*")
        if p.is_file() and not (set(p.relative_to(root).parts) & excluded_parts)
        and p.name not in excluded_names and p.suffix != ".pyc"
    )
missing = [str(p.relative_to(root)) for p in selected if not p.is_file()]
if missing:
    raise SystemExit("Missing files: " + ", ".join(missing))
target.parent.mkdir(exist_ok=True)
with ZipFile(target, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for file in sorted(selected):
        archive.write(file, Path("JalRakshak_Phase03") / file.relative_to(root))
with ZipFile(target) as archive:
    assert archive.testzip() is None
    names = archive.namelist()
    assert len(names) == len(set(names))
    assert not any(part in name for name in names for part in
                   ("/.local/", "/.venv/", "/frontend/node_modules/", "indore-osm-source.xml", "nepal-osm-source.xml", "__pycache__"))
print(f"Created {target} ({target.stat().st_size:,} bytes, {len(selected)} files)")
