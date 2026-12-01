"""One command for the full commute rebuild (M5.5, `refresh --date YYYY-MM-DD`).

    refresh-feeds          download and check the schedules (with --no-download: the local feeds
                           must match data/manifest.csv instead)
    gtfs-check (in here)   the date must be a Tuesday or Wednesday with normal service in
                           every feed; otherwise stop, with pipeline/analysis.json untouched
    analysis.json          the new date is written
    travel-times, aggregate   for every campus (heavy: about 50 min for the three campuses)
    export                 web/public/data/commute.json and neighbourhoods.geojson
    og-image               the link-preview map, from the new commute times
    change report          data/interim/refresh/report-<date>.md, for the PR
    validate --out         reference only, to data/interim/refresh/ (the committed results in
                           pipeline/validation/ stay: their Google times are for their own day);
                           runs last, and a failure there doesn't stop the refresh

Each step runs as its own `python -m mtlhousing …` process: every step reads the new date
from analysis.json, and each routing run gets a fresh JVM. Any failing step stops the run.
Rents are not touched (a newer StatCan quarter is a manual check, M6).
"""

from __future__ import annotations

import json
import subprocess
import sys
from collections.abc import Callable, Sequence
from datetime import date
from pathlib import Path

from mtlhousing import config, gtfs_check

REFRESH_DIR = config.INTERIM_DIR / "refresh"
MOVE_MIN = 5  # report neighbourhoods whose median moved by at least this many minutes
UNREACHABLE_PTS = 5  # … or whose unreachable share moved by at least this many points

Runner = Callable[[Sequence[str]], None]


def run_step(args: Sequence[str]) -> None:
    print(f"\n$ python -m mtlhousing {' '.join(args)}", flush=True)
    subprocess.run([sys.executable, "-m", "mtlhousing", *args], check=True)


def date_problems(day: date, feeds: list[gtfs_check.Feed]) -> list[str]:
    problems = (
        [] if day.weekday() in (1, 2) else [f"{day} is a {day:%A}, not a Tuesday or Wednesday"]
    )
    return problems + gtfs_check.check_date(feeds, day)


def write_analysis_date(day: date, path: Path = config.ANALYSIS_JSON) -> None:
    doc = json.loads(path.read_text(encoding="utf-8"))
    doc["analysis_date"] = day.isoformat()
    path.write_text(
        json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )


# --- change report ----------------------------------------------------------------------


def _median_of(values: list[float]) -> float | None:
    v = sorted(values)
    if not v:
        return None
    m = len(v) // 2
    return v[m] if len(v) % 2 else (v[m - 1] + v[m]) / 2


def change_report(old: dict, new: dict, names: dict[str, str]) -> str:
    """Markdown summary of how the commute numbers moved between two commute.json files."""
    om, nm = old["meta"], new["meta"]
    lines = [
        f"# Commute refresh: {om['analysis_date']} → {nm['analysis_date']}",
        "",
        "| Feed | Before | After |",
        "|---|---|---|",
    ]
    feeds_old = {f["name"]: f for f in om["gtfs_feeds"]}
    for f in nm["gtfs_feeds"]:
        o = feeds_old.get(f["name"], {})
        lines.append(
            f"| {f['name']} | {o.get('version') or '-'} ({o.get('start')}–{o.get('end')}) "
            f"| {f.get('version') or '-'} ({f['start']}–{f['end']}) |"
        )
    if old["results"] == new["results"]:
        lines += ["", "**No commute number changed.**", ""]
        return "\n".join(lines)
    for campus in nm["campuses"]:
        moved, unreach, deltas, gone, added = [], [], [], [], []
        faster, slower, other = [], [], []  # every changed neighbourhood, by name (owner, M6a)
        no_median = []  # a median that appeared or disappeared (e.g. → over the max)
        for qid in sorted(set(old["results"]) | set(new["results"])):
            o = old["results"].get(qid, {}).get(campus)
            n = new["results"].get(qid, {}).get(campus)
            name = names.get(qid, qid)
            if o and not n:
                gone.append(name)
                continue
            if n and not o:
                added.append(name)
                continue
            if not (o and n):
                continue
            if o["median"] is not None and n["median"] is not None:
                d = round(n["median"] - o["median"], 6)  # no 4.999… from float subtraction
                deltas.append(d)
                if abs(d) >= MOVE_MIN:
                    moved.append((d, name, o["median"], n["median"]))
                change = f"{name} ({o['median']} → {n['median']}, {d:+.1f})"
                if d < 0:
                    faster.append((d, change))
                elif d > 0:
                    slower.append((d, change))
                elif o != n:
                    other.append(name)
            elif o["median"] != n["median"]:
                moved.append((0.0, name, o["median"], n["median"]))
                no_median.append(f"{name} ({o['median']} → {n['median']})")
            elif o != n:
                other.append(name)
            ou, nu = o.get("unreachable_share"), n.get("unreachable_share")
            if (
                ou is not None
                and nu is not None
                and round(abs(nu - ou) * 100, 6) >= UNREACHABLE_PTS
            ):
                unreach.append(f"{name}: {ou:.0%} → {nu:.0%}")
        med = _median_of(deltas)
        lines += [
            "",
            f"## {campus}",
            "",
            f"- Neighbourhoods compared: {len(deltas)}; median change {med:+.1f} min"
            if med is not None
            else "- No neighbourhood to compare.",
            f"- Faster ({len(faster)}): " + (", ".join(c for _, c in sorted(faster)) or "none"),
            f"- Slower ({len(slower)}): "
            + (", ".join(c for _, c in sorted(slower, reverse=True)) or "none"),
            f"- Same median ({sum(d == 0 for d in deltas)}); of these, other values changed: "
            + (", ".join(other) or "none"),
            f"- Median appeared or disappeared ({len(no_median)}): "
            + (", ".join(no_median) or "none"),
        ]
        if moved:
            lines += ["", f"Moved by {MOVE_MIN} min or more (median, before → after):", ""]
            for d, name, a, b in sorted(moved, key=lambda t: -abs(t[0])):
                lines.append(
                    f"- {name}: {a} → {b}"
                    + (f" ({d:+.1f})" if a is not None and b is not None else "")
                )
        if unreach:
            lines += ["", f"Unreachable share moved by {UNREACHABLE_PTS} points or more:", ""]
            lines += [f"- {u}" for u in unreach]
        if gone or added:
            lines += [
                "",
                f"- No longer with results: {', '.join(gone) or 'none'}; "
                f"newly with results: {', '.join(added) or 'none'}",
            ]
    return "\n".join(lines) + "\n"


def quartier_names(geojson: Path) -> dict[str, str]:
    gj = json.loads(geojson.read_text(encoding="utf-8"))
    return {f["properties"]["id"]: f["properties"]["name"] for f in gj["features"]}


# --- the command ------------------------------------------------------------------------


def run(
    day: date,
    download: bool = True,
    step: Runner = run_step,
    analysis_json: Path = config.ANALYSIS_JSON,
    commute_json: Path = config.WEB_DATA_DIR / "commute.json",
    geojson: Path = config.WEB_DATA_DIR / "neighbourhoods.geojson",
    out_dir: Path = REFRESH_DIR,
    feeds_loader: Callable[[], list[gtfs_check.Feed]] | None = None,
    local_feeds_check: Callable[[], list[str]] | None = None,
) -> Path:
    """The whole rebuild; returns the change report's path. Stops at the first failure, except
    in validate, which is a reference, not a gate: it runs last, after the report is written,
    and a failure there is printed."""
    if download:
        step(["refresh-feeds"])
    else:
        mismatched = (local_feeds_check or _local_feeds_mismatch)()
        if mismatched:
            raise SystemExit(
                "the feeds in data/raw/gtfs don't match data/manifest.csv: " + ", ".join(mismatched)
            )
    feeds = (feeds_loader or _load_feeds)()
    problems = date_problems(day, feeds)
    if problems:
        raise SystemExit(f"{day} can't be the analysis date: " + "; ".join(problems))
    old = json.loads(commute_json.read_text(encoding="utf-8"))
    write_analysis_date(day, analysis_json)
    for campus in config.CAMPUSES:
        step(["travel-times", "--campus", campus])
        step(["aggregate", "--campus", campus])
    step(["export"])
    step(["og-image"])  # the link-preview map follows the new commute times (M6a)
    out_dir.mkdir(parents=True, exist_ok=True)
    new = json.loads(commute_json.read_text(encoding="utf-8"))
    report = out_dir / f"report-{day}.md"
    report.write_text(
        change_report(old, new, quartier_names(geojson)), encoding="utf-8", newline="\n"
    )
    print(f"\nChange report: {report}", flush=True)
    for campus in config.CAMPUSES:
        out = out_dir / f"validate_{campus}_{day}.csv"
        try:
            step(["validate", "--campus", campus, "--out", str(out)])
        except (subprocess.CalledProcessError, OSError) as e:
            print(f"validate {campus} failed ({e}); reference only, the refresh stands.")
    return report


def _load_feeds() -> list[gtfs_check.Feed]:
    return [gtfs_check.load_feed(p, n) for n, p in config.GTFS_FEEDS.items()]


def _local_feeds_mismatch() -> list[str]:
    """Feeds in data/raw/gtfs that are missing or differ from their manifest row."""
    from mtlhousing import feeds

    rows = {r["file"]: r["sha256"] for r in feeds.read_manifest()}
    return [
        name
        for name, path in config.GTFS_FEEDS.items()
        if not path.exists() or feeds.sha256(path) != rows.get(feeds.manifest_key(name))
    ]
