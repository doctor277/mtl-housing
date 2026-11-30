"""Stop position corrections applied to the GTFS feeds before R5 reads them (M6a).

A correction is a data fix, not a routing setting: it moves one stop to its position in
OpenStreetMap, cited in pipeline/gtfs_corrections/stop_corrections.csv. Each row records the
GTFS position it replaces, so a refreshed feed is never corrected blindly: if the stop is gone
or the publisher has moved it, preparing the feeds stops and asks for the row to be re-checked
(or removed, if the publisher fixed it).

The corrected feeds are written to data/interim/gtfs_prepared/. Only stops.txt changes, and
only the corrected rows; every other file in the zip is copied byte for byte. Feeds without
corrections are used as downloaded.
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import zipfile
from pathlib import Path

from mtlhousing import config

CORRECTIONS_CSV = config.REPO_ROOT / "pipeline" / "gtfs_corrections" / "stop_corrections.csv"
PREPARED_DIR = config.INTERIM_DIR / "gtfs_prepared"
COLUMNS = ["feed", "stop_id", "gtfs_lat", "gtfs_lon", "lat", "lon", "source", "reason"]
SAME_POSITION_DEG = 1e-6  # GTFS positions are recorded with 6 decimals


def load_corrections(path: Path = CORRECTIONS_CSV) -> list[dict[str, str]]:
    with path.open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != COLUMNS:
            raise ValueError(f"{path.name}: columns must be {COLUMNS}, got {reader.fieldnames}")
        rows = list(reader)
    for r in rows:
        if r["feed"] not in config.GTFS_FEEDS:
            raise ValueError(f"{path.name}: unknown feed {r['feed']!r}")
        if not r["source"].strip() or not r["reason"].strip():
            raise ValueError(f"{path.name}: {r['stop_id']} needs a source and a reason")
        for k in ("gtfs_lat", "gtfs_lon", "lat", "lon"):
            float(r[k])
    keys = [(r["feed"], r["stop_id"]) for r in rows]
    if len(keys) != len(set(keys)):
        raise ValueError(f"{path.name}: a stop is corrected twice")
    return rows


def corrected_stops_txt(text: str, corrections: list[dict[str, str]], feed: str) -> str:
    """stops.txt with the corrected rows moved; every other row unchanged."""
    lines = text.splitlines(keepends=True)
    header = next(csv.reader([lines[0]]))
    i_id, i_lat, i_lon = (header.index(c) for c in ("stop_id", "stop_lat", "stop_lon"))
    todo = {c["stop_id"]: c for c in corrections}
    out = [lines[0]]
    for line in lines[1:]:
        fields = next(csv.reader([line])) if line.strip() else []
        c = todo.pop(fields[i_id], None) if fields else None
        if c is None:
            out.append(line)
            continue
        lat, lon = float(fields[i_lat]), float(fields[i_lon])
        if (
            abs(lat - float(c["gtfs_lat"])) > SAME_POSITION_DEG
            or abs(lon - float(c["gtfs_lon"])) > SAME_POSITION_DEG
        ):
            raise ValueError(
                f"{feed}: stop {c['stop_id']} is now at {lat}, {lon}, not at the "
                f"{c['gtfs_lat']}, {c['gtfs_lon']} the correction was written for. Re-check "
                f"the row in {CORRECTIONS_CSV.name} (or remove it if the publisher fixed it)."
            )
        fields[i_lat], fields[i_lon] = c["lat"], c["lon"]
        buf = io.StringIO()
        csv.writer(buf, lineterminator=line[len(line.rstrip("\r\n")) :] or "\n").writerow(fields)
        out.append(buf.getvalue())
    if todo:
        raise ValueError(
            f"{feed}: stop(s) {sorted(todo)} from {CORRECTIONS_CSV.name} are not in the feed. "
            "Re-check the rows (or remove them if the publisher fixed the stops)."
        )
    return "".join(out)


def write_corrected(src: Path, dest: Path, corrections: list[dict[str, str]], feed: str) -> None:
    """Copy the zip with stops.txt corrected; other members byte for byte, same timestamps."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(".zip.part")
    with zipfile.ZipFile(src) as zin, zipfile.ZipFile(part, "w", zipfile.ZIP_DEFLATED) as zout:
        for info in zin.infolist():
            data = zin.read(info)
            if info.filename == "stops.txt":
                bom = data.startswith(b"\xef\xbb\xbf")  # kept, like everything else
                text = data.decode("utf-8-sig")
                data = (b"\xef\xbb\xbf" if bom else b"") + corrected_stops_txt(
                    text, corrections, feed
                ).encode("utf-8")
            zout.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)
    part.replace(dest)


def _stamp(src: Path, corrections: list[dict[str, str]]) -> str:
    h = hashlib.sha256(src.read_bytes())
    h.update(json.dumps(corrections, sort_keys=True, ensure_ascii=False).encode("utf-8"))
    return h.hexdigest()


def prepared_feeds(
    feeds: dict[str, Path] | None = None,
    corrections_csv: Path = CORRECTIONS_CSV,
    out_dir: Path = PREPARED_DIR,
) -> dict[str, Path]:
    """The feed files R5 should read: corrected copies where a correction applies (rebuilt
    only when the feed or the corrections change), the downloaded files otherwise."""
    feeds = feeds if feeds is not None else dict(config.GTFS_FEEDS)
    rows = load_corrections(corrections_csv)
    out = {}
    for name, src in feeds.items():
        mine = [r for r in rows if r["feed"] == name]
        if not mine:
            out[name] = src
            continue
        dest = out_dir / src.name
        stamp_file = dest.with_suffix(".stamp")
        stamp = _stamp(src, mine)
        if not (dest.exists() and stamp_file.exists() and stamp_file.read_text() == stamp):
            write_corrected(src, dest, mine, name)
            stamp_file.write_text(stamp)
        out[name] = dest
    return out
