"""M5.3a (owner's M5 decision 5): the bilingual re-export changes only text, never a number.

The site's data files now carry each shown text as {"en": ..., "fr": ...}. These tests prove,
on the committed files, that:
- every number (and every key, null, boolean and empty list or dict) is exactly what the last
  English-only export wrote, and
- every English text is unchanged too, except the credit lines the owner asked to change
  (CREDIT_FIXES: transit and Ville de Montréal wording, CMHC's licence notice).

The pre-M5.3a values are pinned as SHA-256 fingerprints, computed from the files on main at
6b88ece. CI checks out one commit only, so the old files can't be read from git there.
The fingerprints describe those inputs only: once the data is refreshed (new schedules, a new
StatCan quarter, ...), the pinned check skips and says so, and the structural checks still run.
"""

from __future__ import annotations

import hashlib
import json
import subprocess

import pytest

from mtlhousing import config, i18n

FILES = ("commute.json", "rent.json", "neighbourhoods.geojson")


def english(obj):
    """The file as an English-only export would have written it: {"en","fr"} -> its "en"."""
    if i18n.is_text(obj):
        return obj["en"]
    if isinstance(obj, dict):
        return {k: english(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [english(v) for v in obj]
    return obj


def leaves(obj, path=""):
    """(path, value) for every leaf, in file order. An empty list or dict is a leaf too, so
    dropping `"flags": []` or turning [] into {} changes the fingerprint."""
    if isinstance(obj, dict) and obj:
        for k, v in obj.items():
            yield from leaves(v, f"{path}/{k}")
    elif isinstance(obj, list) and obj:
        for i, v in enumerate(obj):
            yield from leaves(v, f"{path}/{i}")
    else:
        yield path, obj


# Written at every export, so not part of the comparison.
VOLATILE = {"/meta/generated_at"}


def fingerprint(pairs) -> str:
    data = json.dumps([[p, v] for p, v in pairs], ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(data.encode("utf-8")).hexdigest()


def numbers_fingerprint(obj) -> str:
    """Every non-text leaf (numbers, booleans, nulls) with its path."""
    return fingerprint(
        (p, v) for p, v in leaves(english(obj)) if not isinstance(v, str) and p not in VOLATILE
    )


def english_text_fingerprint(obj, replace: dict[str, str] | None = None) -> str:
    """Every English text leaf with its path; `replace` maps an old text to its fixed one."""
    replace = replace or {}
    return fingerprint(
        (p, replace.get(v, v))
        for p, v in leaves(english(obj))
        if isinstance(v, str) and p not in VOLATILE
    )


def load(name: str):
    return json.loads((config.WEB_DATA_DIR / name).read_text(encoding="utf-8"))


# The English credit lines the owner asked to change, old -> new (M5.3a): the transit line
# ("licensed under CC BY 4.0"), the Ville de Montréal line (the city's suggested credit, with the
# dataset name; it was in two versions) and CMHC's (its licence notice, word for word).
VILLE_NEW = (
    "With data from Quartiers de référence en habitation taken from the Ville de Montréal open "
    "data website, licensed under CC BY 4.0."
)
CREDIT_FIXES = {
    "Transit schedules: Société de transport de Montréal, Réseau express métropolitain and exo, "
    "CC BY 4.0. Travel times are derived from these schedules.": "Transit schedules: Société de "
    "transport de Montréal, Réseau express métropolitain and exo, licensed under CC BY 4.0. "
    "Travel times are derived from these schedules.",
    "Contains data from the Ville de Montréal open data portal, CC BY 4.0.": VILLE_NEW,
    (
        "Contains data from the Ville de Montréal open data portal, licensed under CC BY 4.0."
    ): VILLE_NEW,
    "Adapted from Canada Mortgage and Housing Corporation, Rental Market Survey, October 2025. "
    "This does not constitute an endorsement by CMHC.": "Adapted from Canada Mortgage and Housing "
    "Corporation, Rental Market Survey, October 2025. This does not constitute an endorsement by "
    "Canada Mortgage and Housing Corporation of this product.",
}

# English texts the owner changed after M5.3a, mapped back to the text the pins were taken
# with, so every other text stays checked: the room figure is StatCan's Montréal CMA, so
# "Greater Montréal", not "Montréal-wide" (owner, #26).
LATER_TEXT_CHANGES = {
    "Greater Montréal (Montréal CMA) average asking rent for a room, not per neighbourhood": (
        "Montréal-wide average asking rent for a room, not per neighbourhood"
    ),
}

# Fingerprints of the last English-only export (main at 6b88ece), English texts with the two
# credit fixes applied.
PINNED = {
    "commute.json": (
        "f29b31ff7d071174315e9014714fce8f72b98cad52291832d15b4daa17a36fb1",
        "4f8ba7b5391f5c2012bfb1c2ee1ddc23dd68a86647edf9e6843a6a7c573962c6",
    ),
    "rent.json": (
        "29db5be3a1a04c28cd81d3ed2ce92b7e573c67bfd2385052781f04cfe93c282a",
        "9461646c2305d688116d055d760dbf6cbb7585af94ad757ffb8f447c7a6a527a",
    ),
    "neighbourhoods.geojson": (
        "cd3986cd80b54ebac330b7c756b8b4eaf9f758bfef63ee510d398e40f86cc4e3",
        "770a8cabce13adb561f2a0e15272c5c33a91b8be1339fe96171429190970352f",
    ),
}

# The inputs of that export. The pinned check applies only while the files still come from them.
PINNED_INPUTS = {
    "analysis_date": "2026-12-01",
    "gtfs_feeds": [
        {
            "name": "stm",
            "version": "20261029135439_26N",
            "start": "2026-08-24",
            "end": "2027-01-03",
        },
        {"name": "rem", "version": "20260520", "start": "2026-05-19", "end": "2026-12-31"},
        {"name": "exo_trains", "version": None, "start": "2026-10-19", "end": "2027-01-03"},
    ],
    "osm_date": "2026-11-19T21:22:20Z",
    "cmhc_period": "October 2025",
    "statcan_quarter": "2026 Q2",
    "statcan_released": "2026-09-09",
}


def current_inputs() -> dict:
    c, r = load("commute.json")["meta"], load("rent.json")["meta"]
    return {
        "analysis_date": c["analysis_date"],
        "gtfs_feeds": c["gtfs_feeds"],
        # M6a: a stop correction changes the routing inputs too (absent before M6a).
        **(
            {"gtfs_stop_corrections": c["gtfs_stop_corrections"]}
            if "gtfs_stop_corrections" in c
            else {}
        ),
        "osm_date": c["osm_date"],
        "cmhc_period": r["cmhc"]["period"],
        "statcan_quarter": r["statcan"]["quarter"],
        "statcan_released": r["statcan"]["released"],
    }


have_files = all((config.WEB_DATA_DIR / f).exists() for f in FILES)
pytestmark = pytest.mark.skipif(not have_files, reason="run export and rent-export first")

# Which inputs each file depends on (pr-reviewer, M6a): a routing refresh retires only
# commute.json's pins; rent.json and the boundaries keep being checked.
ROUTING_INPUTS = ("analysis_date", "gtfs_feeds", "gtfs_stop_corrections", "osm_date")
RENT_INPUTS = ("cmhc_period", "statcan_quarter", "statcan_released")
INPUTS_BY_FILE = {
    "commute.json": ROUTING_INPUTS,
    "rent.json": RENT_INPUTS,
    "neighbourhoods.geojson": (),  # boundaries and dwelling counts: none of the above
}


def inputs_changed(name: str) -> bool:
    now = current_inputs()
    return any(now.get(k) != PINNED_INPUTS.get(k) for k in INPUTS_BY_FILE[name])


@pytest.mark.parametrize("name", FILES)
def test_reexport_keeps_every_number(name):
    if inputs_changed(name):
        pytest.skip("data refreshed since M5.3a: the pinned pre-M5.3a fingerprints no longer apply")
    got = numbers_fingerprint(load(name))
    assert got == PINNED[name][0], f"{name}: a number, key or null changed"


@pytest.mark.parametrize("name", FILES)
def test_reexport_keeps_every_english_text_but_the_two_credit_fixes(name):
    if inputs_changed(name):
        pytest.skip("data refreshed since M5.3a: the pinned pre-M5.3a fingerprints no longer apply")
    got = english_text_fingerprint(load(name), LATER_TEXT_CHANGES)
    assert got == PINNED[name][1], f"{name}: an English text changed"


BASE_COMMIT = "6b88ece"


def main_file(name: str):
    """The file as committed at BASE_COMMIT, or None without git history (CI checks out one
    commit)."""
    try:
        out = subprocess.run(
            ["git", "show", f"{BASE_COMMIT}:web/public/data/{name}"],
            cwd=config.WEB_DATA_DIR,
            capture_output=True,
            check=True,
        ).stdout
    except (OSError, subprocess.CalledProcessError):
        return None
    return json.loads(out.decode("utf-8"))


@pytest.mark.parametrize("name", FILES)
def test_pins_are_the_fingerprints_of_the_last_english_only_export(name):
    """Where the pins come from: recomputed from BASE_COMMIT's files (local runs only)."""
    old = main_file(name)
    if old is None:
        pytest.skip(f"no git history for {BASE_COMMIT} here (CI checks out one commit)")
    assert numbers_fingerprint(old) == PINNED[name][0]
    assert english_text_fingerprint(old, CREDIT_FIXES) == PINNED[name][1]


def test_the_credit_fixes_are_in_the_files():
    files = [load("commute.json"), load("rent.json")]
    credits = [english(s) for f in files for s in f["meta"]["sources"]]
    for fixed in CREDIT_FIXES.values():
        assert fixed in credits
    for old in CREDIT_FIXES:
        assert old not in credits


def shown_texts(obj, path=""):
    """Every bilingual text in a file, with its path."""
    if i18n.is_text(obj):
        yield path, obj
    elif isinstance(obj, dict):
        for k, v in obj.items():
            yield from shown_texts(v, f"{path}/{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from shown_texts(v, f"{path}/{i}")


def test_every_text_the_site_shows_is_bilingual():
    c, r = load("commute.json")["meta"], load("rent.json")["meta"]
    shown = [*c["sources"], *r["sources"], *[o["reason"] for o in c["out_of_scope"]]]
    shown += [n["text"] for n in r["crosswalk_notes"]] + list(r["grade_words"].values())
    for camp in c["campuses"].values():
        shown += [camp["name"], *[d["name"] for d in camp["destinations"]]]
    assert all(i18n.is_text(x) for x in shown)
    # Same in both languages on purpose: proper names, and CMHC's "excellent" (its French legend).
    same_ok = {"excellent"}
    for path, t in [*shown_texts(c), *shown_texts(r)]:
        assert t["en"].strip() and t["fr"].strip(), path
        assert t["fr"] != t["en"] or path.endswith("/name") or t["en"] in same_ok, (
            f"{path}: French equals English"
        )


def test_no_bilingual_text_in_the_geometry_file():
    assert list(shown_texts(load("neighbourhoods.geojson"))) == []
