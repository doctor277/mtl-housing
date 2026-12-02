"""The link-preview image (og:image, M6a): the island coloured by the real UdeM commute medians.

Made from the committed web data (neighbourhoods.geojson, commute.json) with the site's own
commute classes and colours (web/lib/legend.ts, checked by a test), so it shows what the site
shows. No words: the same picture serves both languages, each with its own alt text. UdeM is
the site's example search. M6a.2 reuses it as the first screen's map.

    python -m mtlhousing og-image
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import geopandas as gpd
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from shapely.geometry import Point  # noqa: E402

from mtlhousing import config  # noqa: E402

CAMPUS = "udem"
# web/lib/legend.ts (tested): class edges sit at .5, as on the map.
BIN_UPPER_MIN = [20, 30, 45, 60, 90]
COMMUTE_COLOURS = ["#1a9850", "#91cf60", "#d9ef8b", "#fee08b", "#fc8d59", "#d73027"]
OVER_MAX_COLOUR = "#7f0000"
NO_DATA_COLOUR = "#999999"
NO_RESIDENTS_COLOUR = "#d4d4d4"
# web/app/globals.css and QuartierMap.tsx (tested).
PAPER = "#f8fafc"
INK = "#0f172a"
# The brand colour (--color-brand, M6a.2): the campus pin, as on the live commute ripple (owner).
BRAND = "#6b2d72"

SIZE_PX = (1200, 630)  # Open Graph's recommended size
DPI = 100
PROJECTED_CRS = 32188  # NAD83 / MTM zone 8: Montréal's shape, undistorted
TARGETS = [
    config.REPO_ROOT / "web" / "app" / "(fr)" / "opengraph-image.png",
    config.REPO_ROOT / "web" / "app" / "(en)" / "en" / "opengraph-image.png",
]
ALT = {
    TARGETS[0].with_suffix(".alt.txt"): (
        "Carte de l’île de Montréal : chaque quartier est coloré selon son temps de trajet "
        "typique en transport en commun vers l’Université de Montréal, du vert (court) au "
        "rouge (long)."
    ),
    TARGETS[1].with_suffix(".alt.txt"): (
        "Map of the island of Montréal: each neighbourhood is coloured by its typical transit "
        "commute to the Université de Montréal, from green (short) to red (long)."
    ),
}


def commute_colour(result: dict | None) -> str:
    """The map's colour for one neighbourhood (QuartierMap.tsx commuteColour)."""
    if not result:
        return NO_DATA_COLOUR
    median = result.get("median")
    if median is None:
        return OVER_MAX_COLOUR if "median" in result.get("over_max", []) else NO_DATA_COLOUR
    for upper, colour in zip(BIN_UPPER_MIN, COMMUTE_COLOURS, strict=False):
        if median < upper + 0.5:
            return colour
    return COMMUTE_COLOURS[-1]


@dataclass(frozen=True)
class Layout:
    size_px: tuple[int, int]
    axes: tuple[float, float, float, float]  # map area, as fractions of the image
    pin_area: float  # marker area in points² (1 pt = 100/72 px at 100 dpi)
    pin_ring: float
    edge: float
    # Settled at a max commute (the ripple's first paint): neighbourhoods over it in the
    # island's neutral grey, those without a commute figure in the no-data grey (M6c.1); None
    # draws every class.
    max_min: int | None = None
    # The campus pin: ink like the site's maps; plum only on the ripple (owner's three uses).
    pin_colour: str = INK


# The ripple's neutral island (--color-line, web/lib/brand.ts NEUTRAL_COLOUR).
NEUTRAL = "#e2e8f0"
# The first screen's starting max commute: the example search's (web/lib/search.ts).
HERO_MAX_MIN = 45
# The ripple's codes for a neighbourhood without a median (hero.json, CommuteRipple.tsx): no
# commute data, drawn in the maps' no-data grey; over the trip limit, drawn like any
# neighbourhood over the max; nobody lives there (the park), drawn as on the results map,
# light grey with a dashed outline (owner, #26). The key tells them apart (M6c.1).
HERO_NO_DATA = -1
HERO_OVER_LIMIT = -2
HERO_NO_RESIDENTS = -3
# The results map's no-residents outline (QuartierMap.tsx "no-residents-line": #333, 1.5 px,
# dashes 2 × width): about 1 px on the hero, which a phone shows at half size.
PARK_LINE = "#333333"
PARK_LINE_WIDTH = 1.4  # points: 2 px at 100 dpi, so 1 CSS px on screen
PARK_DASHES = (0, (2, 2))


def hero_median(result: dict | None, no_residents: bool) -> float:
    """One neighbourhood's median for the ripple, or one of the codes above."""
    if no_residents:
        return HERO_NO_RESIDENTS
    if not result:
        return HERO_NO_DATA
    if result.get("median") is None:
        return HERO_OVER_LIMIT if "median" in result.get("over_max", []) else HERO_NO_DATA
    return result["median"]


# The link preview: a pin about 46 px across, so it still reads at the ~300 px of a chat
# preview (about 12 px there; Impeccable, M6a) while the campus's own green shows around it.
PREVIEW = Layout(SIZE_PX, (0.02, 0.03, 0.96, 0.94), 1000, 4, 0.8)
# The first screen's hero (M6a.2, owner): the island alone, cropped tight, shown about 358 px
# wide on a phone (half of 720, for sharp 2× screens), so the pin is about 16 px there.
# 9:4, shorter than the 9:5 of M6a.2 so the map sits closer under the search (M6c.1, owner).
# It is drawn settled at HERO_MAX_MIN, so first paint equals the live ripple's end state and
# matches the key under it (Impeccable, M6a.2); white edges as on the live map.
HERO = Layout((720, 320), (0.0, 0.01, 1.0, 0.98), 520, 3, 0.6, HERO_MAX_MIN, BRAND)
HERO_TARGET = config.REPO_ROOT / "web" / "public" / "images" / "commute-udem-hero.png"


def render(
    out: Path,
    geojson: Path = config.WEB_DATA_DIR / "neighbourhoods.geojson",
    commute_json: Path = config.WEB_DATA_DIR / "commute.json",
    layout: Layout = PREVIEW,
) -> None:
    gdf = gpd.read_file(geojson)
    commute = json.loads(commute_json.read_text(encoding="utf-8"))
    results = commute["results"]

    def colour(qid: str, no_residents: bool) -> str:
        r = results.get(qid, {}).get(CAMPUS)
        if layout.max_min is None:
            return NO_RESIDENTS_COLOUR if no_residents else commute_colour(r)
        m = hero_median(r, no_residents)
        if m == HERO_NO_RESIDENTS:
            return NO_RESIDENTS_COLOUR
        if m == HERO_NO_DATA:
            return NO_DATA_COLOUR
        # Within the max by the shortlist's rule: round(median) <= max, i.e. median < max + .5.
        return commute_colour(r) if 0 <= m < layout.max_min + 0.5 else NEUTRAL

    gdf["colour"] = [
        colour(qid, nr)
        for qid, nr in zip(gdf["id"], gdf["no_residents"].fillna(False), strict=True)
    ]
    edge_colour = PAPER if layout.max_min is None else "#ffffff"
    gdf = gdf.to_crs(PROJECTED_CRS)
    dest = commute["meta"]["campuses"][CAMPUS]["destinations"][0]
    pin = gpd.GeoSeries([Point(dest["lon"], dest["lat"])], crs=4326).to_crs(PROJECTED_CRS)

    w, h = layout.size_px
    fig = plt.figure(figsize=(w / DPI, h / DPI), dpi=DPI, facecolor=PAPER)
    ax = fig.add_axes(layout.axes)
    ax.set_facecolor(PAPER)
    gdf.plot(ax=ax, color=gdf["colour"], edgecolor=edge_colour, linewidth=layout.edge)
    if layout.max_min is not None:
        # The hero only: the park's dashed outline, as on the results map (owner, #26).
        park = gdf[gdf["no_residents"].fillna(False).astype(bool)]
        if not park.empty:
            park.boundary.plot(
                ax=ax, color=PARK_LINE, linewidth=PARK_LINE_WIDTH, linestyle=PARK_DASHES
            )
    ax.scatter(
        pin.x,
        pin.y,
        s=layout.pin_area,
        color=layout.pin_colour,
        edgecolor=PAPER,
        linewidth=layout.pin_ring,
        zorder=3,
    )
    ax.set_aspect("equal")
    ax.set_axis_off()
    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, dpi=DPI, facecolor=PAPER)
    plt.close(fig)


HERO_JSON = config.WEB_DATA_DIR / "hero.json"
# Outline simplification for the first screen's ripple (M6a.2): 25 m in metres (MTM 8), far
# below a pixel at the island-wide zoom of a phone (~120 m per CSS pixel), and coordinates to
# 5 decimals (about 1 m). It keeps the file small for phones; the full outlines stay in
# neighbourhoods.geojson for the results map.
HERO_SIMPLIFY_M = 25
HERO_DECIMALS = 5


def hero_features(
    geojson: Path = config.WEB_DATA_DIR / "neighbourhoods.geojson",
    commute_json: Path = config.WEB_DATA_DIR / "commute.json",
) -> dict:
    """The ripple's data: each neighbourhood's simplified outline and its median commute to
    every campus, or a code for none (hero_median)."""
    from shapely import set_precision

    gdf = gpd.read_file(geojson)
    commute = json.loads(commute_json.read_text(encoding="utf-8"))
    campuses = list(commute["meta"]["campuses"])
    geoms = (
        gdf.to_crs(PROJECTED_CRS)
        .geometry.simplify(HERO_SIMPLIFY_M, preserve_topology=True)
        .to_crs(4326)
        .apply(lambda g: set_precision(g, 10**-HERO_DECIMALS))
    )
    features = []
    for (_, row), geom in zip(gdf.iterrows(), geoms, strict=True):
        if geom.is_empty:
            continue
        results = commute["results"].get(row["id"], {})
        props = {
            "id": row["id"],
            **{f"m_{c}": hero_median(results.get(c), row["no_residents"]) for c in campuses},
        }
        features.append(
            {"type": "Feature", "properties": props, "geometry": geom.__geo_interface__}
        )
    return {"type": "FeatureCollection", "features": features}


def write_hero_json(out: Path = HERO_JSON) -> Path:
    out.write_text(
        json.dumps(hero_features(), ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    return out


def run() -> list[Path]:
    for target in TARGETS:
        render(target)
    render(HERO_TARGET, layout=HERO)
    write_hero_json()
    for path, text in ALT.items():
        path.write_text(text + "\n", encoding="utf-8", newline="\n")
    return [*TARGETS, HERO_TARGET, HERO_JSON, *ALT]
