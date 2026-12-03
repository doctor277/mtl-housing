"""Check our rent pattern against CMHC's asking rents (M6c.3, owner's decision 2026-12-02).

Our estimates scale each area's *average* rent ratio to the CMA (all units, long-time tenants
included) by StatCan's citywide asking rent (docs/methodology.md, Rent). CMHC also publishes
the average rent of *vacant* units, which is what landlords ask (table 3.1.9). For each CMHC
zone on the island and each of the site's sizes, this compares

    vacant ratio   = zone vacant rent / CMA vacant rent        (what new leases look like)
    all-unit ratio = zone average rent / CMA average rent      (what our estimates use)

Ratios, not dollars: the citywide level is StatCan's job. Where the two ratios agree, the
pattern our estimates use holds for asking rents too. Where the vacant ratio is higher, asking
rents in that zone sit further above the city's than our estimates say, so ours are likely low
there (and the reverse).

"Agree" means within the margin CMHC's grades allow: each grade bounds the estimate's
coefficient of variation (cmhc_vacant.GRADE_MAX_CV). The four values' bounds are combined
as if independent, sqrt(sum of CV²), times 1.96 for about 95%, on a log scale. A zone's vacant
units are a small part of its rental units, so treating the vacant and all-unit averages as
independent is close. Using the bounds, not the (unpublished) CVs, makes "agree" generous: a
"higher" or "lower" is a difference the survey's precision can't explain.

This never changes an estimate. The result is published on /sources with its limits.
"""

from __future__ import annotations

import math
from pathlib import Path

import pandas as pd

from mtlhousing import cmhc_vacant, config, i18n

UNITS = ("studio", "1br", "2br")  # the site's sizes
RESULTS = ("agree", "higher", "lower", "no_data")
VACANT_CHECK_JSON = config.WEB_DATA_DIR / "vacant_check.json"
DECIMALS = 3


def _known(value: float, grade: str | None) -> bool:
    return grade is not None and not pd.isna(grade) and not math.isnan(value)


def compare(
    vz: float,
    vz_grade: str | None,
    vc: float,
    vc_grade: str | None,
    az: float,
    az_grade: str | None,
    ac: float,
    ac_grade: str | None,
    z: float = config.VACANT_CHECK_Z,
) -> dict:
    """One zone and size: zone vacant (vz), CMA vacant (vc), zone all units (az), CMA all
    units (ac), each with its CMHC grade. `gap` = vacant ratio / all-unit ratio - 1. The gaps
    that agree run from `margin_low` to `margin_high`, as shares: the margin is symmetric on a
    log scale, so not on this one (e.g. -26% to +35%)."""
    vacant = round(vz / vc, DECIMALS) if _known(vz, vz_grade) and _known(vc, vc_grade) else None
    every = round(az / ac, DECIMALS) if _known(az, az_grade) and _known(ac, ac_grade) else None
    if vacant is None or every is None:
        return {
            "vacant_ratio": vacant,
            "all_ratio": every,
            "gap": None,
            "margin_low": None,
            "margin_high": None,
            "result": "no_data",
        }
    cv = cmhc_vacant.GRADE_MAX_CV
    m = z * math.sqrt(sum(cv[g] ** 2 for g in (vz_grade, vc_grade, az_grade, ac_grade)))
    d = math.log((vz / vc) / (az / ac))
    result = "agree" if abs(d) <= m else ("higher" if d > 0 else "lower")
    return {
        "vacant_ratio": vacant,
        "all_ratio": every,
        "gap": round(math.exp(d) - 1, DECIMALS),
        "margin_low": round(math.exp(-m) - 1, DECIMALS),
        "margin_high": round(math.exp(m) - 1, DECIMALS),
        "result": result,
    }


def _same(a: pd.DataFrame, b: pd.DataFrame, keys: list[str]) -> list[str]:
    """Rows where rent or grade differ (NaN equal to NaN, None equal to None)."""
    m = a.merge(b, on=keys, how="outer", suffixes=("_book", "_hmip"), indicator=True)
    bad = []
    for _, r in m.iterrows():
        rent_ok = (pd.isna(r["rent_book"]) and pd.isna(r["rent_hmip"])) or r["rent_book"] == r[
            "rent_hmip"
        ]
        grade_ok = (pd.isna(r["grade_book"]) and pd.isna(r["grade_hmip"])) or r["grade_book"] == r[
            "grade_hmip"
        ]
        if r["_merge"] != "both" or not (rent_ok and grade_ok):
            bad.append(" ".join(str(r[k]) for k in keys))
    return bad


def build(
    vacant: pd.DataFrame,
    vacant_cma: pd.DataFrame,
    all_units: pd.DataFrame,
    all_cma: pd.DataFrame,
    hmip: dict[str, pd.DataFrame],
    zone_map: pd.DataFrame,
    quartier_map: pd.DataFrame,
    rent: pd.DataFrame,
) -> dict:
    """The check's content for vacant_check.json (without `meta`). `hmip` is cmhc_rent.load's
    output (source 8); its zone and CMA rents must equal table 3.1.2's. `rent` is the rent
    step's output (quartier_id, unit, ratio: the CMHC ratio each estimate uses)."""
    # Only the zones this check uses (the island's, from the crosswalk) and the CMA total: the
    # workbook cuts some long off-island names short ("Saint-Roch-de-l'Ac").
    island = sorted(set(zone_map["cmhc_zone"]))
    cols = ["unit", "rent", "grade"]
    book_zone = all_units.rename(columns={"zone": "area"})[["area", *cols]]
    book_zone = book_zone[book_zone["area"].isin(island)]
    hmip_zone = hmip["zone"][["area", *cols]]
    hmip_zone = hmip_zone[hmip_zone["area"].isin(island)]
    bad = _same(book_zone, hmip_zone, ["area", "unit"]) + _same(
        all_cma[cols], hmip["cma"][cols], ["unit"]
    )
    if bad:
        raise ValueError(
            "table 3.1.2 differs from the HMIP export (source 8): " + "; ".join(bad[:10])
        )

    v = vacant.set_index(["zone", "unit"])
    a = all_units.set_index(["zone", "unit"])
    vc = vacant_cma.set_index("unit")
    ac = all_cma.set_index("unit")
    numbers = vacant.drop_duplicates("zone").set_index("zone")["zone_number"]
    missing = [z for z in island if z not in numbers.index]
    if missing:
        raise ValueError(f"crosswalk zones not in table 3.1.9: {missing}")

    nbhd_zone = zone_map.set_index("cmhc_neighbourhood")["cmhc_zone"]
    qz = quartier_map.assign(zone=quartier_map["cmhc_neighbourhood"].map(nbhd_zone))
    ratio = rent.set_index(["quartier_id", "unit"])["ratio"]

    zones, summary = [], {u: dict.fromkeys(RESULTS, 0) for u in UNITS}
    for zone in sorted(island, key=lambda z: numbers[z]):
        q = qz[qz["zone"] == zone].drop_duplicates("quartier_id").sort_values("quartier_id")
        by_unit = {}
        for unit in UNITS:
            r = compare(
                v.loc[(zone, unit), "vacant"],
                v.loc[(zone, unit), "vacant_grade"],
                vc.loc[unit, "vacant"],
                vc.loc[unit, "vacant_grade"],
                a.loc[(zone, unit), "rent"],
                a.loc[(zone, unit), "grade"],
                ac.loc[unit, "rent"],
                ac.loc[unit, "grade"],
            )
            ours = [ratio.get((qid, unit), math.nan) for qid in q["quartier_id"]]
            ours = [x for x in ours if not math.isnan(x)]
            r["ours"] = {
                "min": round(min(ours), DECIMALS) if ours else None,
                "max": round(max(ours), DECIMALS) if ours else None,
                "n": len(ours),
            }
            summary[unit][r["result"]] += 1
            by_unit[unit] = r
        zones.append(
            {
                "zone": zone,
                "number": int(numbers[zone]),
                "quartiers": [
                    {"id": i, "name": n}
                    for i, n in zip(q["quartier_id"], q["quartier_name"], strict=True)
                ],
                "by_unit": by_unit,
            }
        )

    cma = {
        unit: {
            "vacant_grade": vc.loc[unit, "vacant_grade"],
            "all_grade": ac.loc[unit, "grade"],
            "premium": round(vc.loc[unit, "vacant"] / ac.loc[unit, "rent"] - 1, DECIMALS),
        }
        for unit in UNITS
    }
    # /sources says vacant units "asked more" than the average across Montréal: a survey
    # where they don't needs that text looked at again before it's published.
    low = [unit for unit in UNITS if cma[unit]["premium"] <= 0]
    if low:
        raise ValueError(f"vacant-unit premium at or below zero for {low}: reword /sources first")
    return {"cma": cma, "zones": zones, "summary": summary}


def meta() -> dict:
    return {
        "method_version": "1.0",
        "survey": config.CMHC_RMS_PERIOD,
        "product": "Rental Market Survey Data Tables 2025, Montréal",
        "tables": {"vacant": "3.1.9", "all": "3.1.2"},
        "structure": "Row / Apartment",
        "published": config.CMHC_DATA_TABLES_PUBLISHED,
        "z": config.VACANT_CHECK_Z,
        "grade_max_cv": cmhc_vacant.GRADE_MAX_CV,
        "units": list(UNITS),
        "sources": [CREDIT],
    }


# CMHC's licence notice, word for word, as in rent_export.sources; the product's names are
# its data-tables pages' titles (EN "Rental Market Survey Data Tables", FR "Tableaux de
# données tirés de l’Enquête sur les logements locatifs", both checked 2026-12-03).
CREDIT = i18n.text(
    "Adapted from Canada Mortgage and Housing Corporation, Rental Market Survey Data Tables, "
    f"{config.CMHC_RMS_PERIOD}. This does not constitute an endorsement by Canada Mortgage "
    "and Housing Corporation of this product.",
    "Adaptation de données de la Société canadienne d’hypothèques et de logement, Tableaux de "
    "données tirés de l’Enquête sur les logements locatifs, "
    f"{i18n.period_fr(config.CMHC_RMS_PERIOD)}. La présente ne constitue en aucun cas un appui "
    "de la Société canadienne d’hypothèques et de logement envers ce produit.",
)


def run(path: Path = VACANT_CHECK_JSON) -> dict:
    """Read the workbook, the HMIP exports, the crosswalk and the rent step's output; write
    vacant_check.json. Needs `python -m mtlhousing rent` to have run."""
    from mtlhousing import cmhc_rent, crosswalk, export

    if not config.RENT_BY_QUARTIER_CSV.exists():
        raise FileNotFoundError(
            f"{config.RENT_BY_QUARTIER_CSV} missing: run `python -m mtlhousing rent`"
        )
    vacant, vacant_cma = cmhc_vacant.read_vacant(
        config.CMHC_DATA_TABLES_XLSX, config.CMHC_RMS_PERIOD
    )
    all_units, all_cma = cmhc_vacant.read_all_units(config.CMHC_DATA_TABLES_XLSX)
    hmip = cmhc_rent.load(config.CMHC_RENT_CSV, config.CMHC_RMS_PERIOD)
    rent = pd.read_csv(config.RENT_BY_QUARTIER_CSV, dtype={"quartier_id": str})
    out = {
        "meta": meta(),
        **build(
            vacant,
            vacant_cma,
            all_units,
            all_cma,
            hmip,
            crosswalk.load_zone_map(config.CMHC_NBHD_TO_ZONE_CSV),
            crosswalk.load_quartier_map(config.QUARTIER_TO_CMHC_CSV),
            rent,
        ),
    }
    export.write_json(out, path)
    return out
