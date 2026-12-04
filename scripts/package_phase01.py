"""Build the portable Phase 01 source/runtime archive, excluding private reports."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
target = root / "output" / "JalRakshak_Phase01.zip"
required = root / "frontend" / "dist" / "index.html"
if not required.is_file():
    raise SystemExit("Run npm run build before packaging.")

files = [
    "package.json", "package-lock.json", "server.cjs", "geo.cjs",
    "route-weather.cjs", "map-coordinates.js", "start-windows.bat",
    "README.md", "VIDEO_SCRIPT.md", "index.html", "styles.css",
    "live.css", "live.js", "experience.css", "experience.js", "favicon.svg",
    "frontend/package.json", "frontend/package-lock.json", "frontend/index.html",
    "frontend/tsconfig.json", "frontend/vite.config.ts",
    "tests/geo.test.cjs", "tests/server.test.cjs", "tests/route-weather.test.cjs",
    "tests/map-ui.test.cjs", "scripts/package_phase01.py",
    "output/pdf/JalRakshak_Product_Requirements_Document.pdf",
    "node_modules/leaflet/LICENSE", "node_modules/leaflet/package.json",
]
folders = ["frontend/src", "frontend/public", "frontend/dist", "docs", "node_modules/leaflet/dist"]
selected = {root / name for name in files}
for folder in folders:
    selected.update(p for p in (root / folder).rglob("*") if p.is_file() and p.name != ".DS_Store")
missing = [str(p.relative_to(root)) for p in selected if not p.is_file()]
if missing:
    raise SystemExit("Missing package files: " + ", ".join(missing))
target.parent.mkdir(exist_ok=True)
with ZipFile(target, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for file in sorted(selected):
        archive.write(file, Path("JalRakshak_Phase01") / file.relative_to(root))
with ZipFile(target) as archive:
    assert archive.testzip() is None
    names = archive.namelist()
    assert not any("/.local/" in n or "/frontend/node_modules/" in n for n in names)
print(f"Created {target} ({target.stat().st_size:,} bytes, {len(selected)} files)")
