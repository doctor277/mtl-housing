"""The link-preview image (M6a) uses the site's own commute classes and colours."""

import re

from mtlhousing import config, og_image

WEB = config.REPO_ROOT / "web"


def ts_const(text: str, name: str) -> str:
    return re.search(rf"export const {name} = ([^;]+);", text).group(1)


def test_classes_and_colours_are_the_sites():
    legend = (WEB / "lib" / "legend.ts").read_text(encoding="utf-8")
    assert ts_const(legend, "BIN_UPPER_MIN") == str(og_image.BIN_UPPER_MIN).replace("'", '"')
    assert re.findall(r"#[0-9a-f]{6}", ts_const(legend, "COMMUTE_COLOURS")) == (
        og_image.COMMUTE_COLOURS
    )
    for name in ("OVER_MAX_COLOUR", "NO_DATA_COLOUR", "NO_RESIDENTS_COLOUR"):
        assert ts_const(legend, name) == f'"{getattr(og_image, name)}"'
    css = (WEB / "app" / "globals.css").read_text(encoding="utf-8")
    assert f"--color-paper: {og_image.PAPER};" in css
    assert f"--color-brand: {og_image.BRAND};" in css  # the campus pin (M6a.2)
    assert f"--color-line: {og_image.NEUTRAL};" in css  # the ripple's neutral island
    # The static first paint is settled at the example search's max commute (M6a.2).
    search = (WEB / "lib" / "search.ts").read_text(encoding="utf-8")
    assert f"maxCommute: {og_image.HERO_MAX_MIN} }};" in search
    assert f'CAMPUS_MARKER_COLOUR = "{og_image.INK}"' in (
        WEB / "app" / "QuartierMap.tsx"
    ).read_text(encoding="utf-8")
    # The link preview's pin is the maps' ink; only the ripple's is plum (owner, M6a.2).
    assert og_image.PREVIEW.pin_colour == og_image.INK
    assert og_image.HERO.pin_colour == og_image.BRAND


def test_class_edges_sit_at_half_minutes_like_the_map():
    c = og_image.COMMUTE_COLOURS
    assert og_image.commute_colour({"median": 20.4}) == c[0]
    assert og_image.commute_colour({"median": 20.5}) == c[1]
    assert og_image.commute_colour({"median": 90.6}) == c[5]
    assert og_image.commute_colour({"median": None, "over_max": ["median"]}) == (
        og_image.OVER_MAX_COLOUR
    )
    assert og_image.commute_colour({"median": None, "over_max": []}) == og_image.NO_DATA_COLOUR
    assert og_image.commute_colour(None) == og_image.NO_DATA_COLOUR


def test_every_language_has_the_image_and_its_alt_text():
    for target in og_image.TARGETS:
        assert target.exists()
        assert target.with_suffix(".alt.txt").read_text(encoding="utf-8").strip()
    assert og_image.HERO_TARGET.exists()  # the ripple's first paint and fallback (M6a.2)


def test_the_ripple_data_carries_commute_json_medians():
    # M6a.2: hero.json is what the first screen animates; its numbers are commute.json's.
    import json

    hero = json.loads(og_image.HERO_JSON.read_text(encoding="utf-8"))
    commute = json.loads((config.WEB_DATA_DIR / "commute.json").read_text(encoding="utf-8"))
    geo = json.loads((config.WEB_DATA_DIR / "neighbourhoods.geojson").read_text(encoding="utf-8"))
    no_residents = {
        f["properties"]["id"] for f in geo["features"] if f["properties"]["no_residents"]
    }
    campuses = list(commute["meta"]["campuses"])
    assert len(hero["features"]) == len(geo["features"])
    for f in hero["features"]:
        p = f["properties"]
        for c in campuses:
            r = commute["results"].get(p["id"], {}).get(c)
            if p["id"] in no_residents:
                expected = -3
            elif not r:
                expected = -1
            elif r["median"] is None:
                expected = -2 if "median" in r["over_max"] else -1
            else:
                expected = r["median"]
            assert p[f"m_{c}"] == expected, (p["id"], c)
    assert og_image.HERO_JSON.stat().st_size < 120_000  # small enough for phones


def test_the_ripple_tells_over_the_limit_from_no_data():
    # M6c.1: the key separates "over the max" (neutral grey) from "no commute data" (no-data
    # grey); CommuteRipple.tsx reads these two codes. Fake results.
    assert (og_image.HERO_NO_DATA, og_image.HERO_OVER_LIMIT, og_image.HERO_NO_RESIDENTS) == (
        -1,
        -2,
        -3,
    )
    ripple = (WEB / "app" / "_site" / "CommuteRipple.tsx").read_text(encoding="utf-8")
    assert "HERO_NO_DATA = -1" in ripple
    assert "HERO_NO_RESIDENTS = -3" in ripple
    # The park looks as on the results map (owner, #26).
    quartier_map = (WEB / "app" / "QuartierMap.tsx").read_text(encoding="utf-8")
    assert '"line-color": "#333", "line-width": 1.5, "line-dasharray": [2, 2]' in quartier_map
    assert og_image.hero_median({"median": 12.3, "over_max": []}, False) == 12.3
    assert og_image.hero_median({"median": 12.3, "over_max": []}, True) == -3
    assert og_image.hero_median(None, False) == -1
    assert og_image.hero_median({"median": None, "over_max": []}, False) == -1
    assert og_image.hero_median({"median": None, "over_max": ["median"]}, False) == -2
