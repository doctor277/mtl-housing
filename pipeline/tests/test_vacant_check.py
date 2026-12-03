import math

import pandas as pd
import pytest

from mtlhousing import vacant_check

NAN = math.nan


def test_agrees_within_the_margin_cmhc_grades_allow():
    # zone vacant 1100 / CMA vacant 1000 = 1.10; zone all 1050 / CMA all 1000 = 1.05
    r = vacant_check.compare(1100, "b", 1000, "b", 1050, "a", 1000, "a")
    assert r["vacant_ratio"] == 1.1 and r["all_ratio"] == 1.05
    assert r["gap"] == pytest.approx(0.048, abs=1e-3)
    # 1.96 * sqrt(.05² + .05² + .025² + .025²) = 0.155 on a log scale, so the gaps that agree
    # run from exp(-0.155) - 1 to exp(0.155) - 1: not the same distance on each side.
    assert r["margin_low"] == pytest.approx(math.exp(-0.155) - 1, abs=1e-3)
    assert r["margin_high"] == pytest.approx(math.exp(0.155) - 1, abs=1e-3)
    assert r["result"] == "agree"


def test_a_lower_gap_is_beyond_the_lower_bound_not_the_upper_one():
    # A gap of -27% with a log margin of 0.30: inside ±35% (the upper side), but beyond the
    # lower bound, exp(-0.30) - 1 = -26%, so "lower". The bounds say which side holds.
    z = 0.30 / math.sqrt(0.10**2 + 0.025**2 + 0.10**2 + 0.025**2)  # grades d, a, d, a
    r = vacant_check.compare(730, "d", 1000, "a", 1000, "d", 1000, "a", z=z)
    assert r["result"] == "lower"
    assert r["gap"] < r["margin_low"] < 0 < -r["gap"] < r["margin_high"]


def test_higher_and_lower_beyond_the_margin():
    hi = vacant_check.compare(1400, "a", 1000, "a", 1000, "a", 1000, "a")
    assert hi["result"] == "higher" and hi["gap"] == 0.4
    lo = vacant_check.compare(700, "a", 1000, "a", 1000, "a", 1000, "a")
    assert lo["result"] == "lower"


def test_a_grade_d_value_widens_the_margin():
    # +15%: beyond grade a's margin, within grade d's
    assert vacant_check.compare(1150, "a", 1000, "a", 1000, "a", 1000, "a")["result"] == "higher"
    assert vacant_check.compare(1150, "d", 1000, "a", 1000, "a", 1000, "a")["result"] == "agree"


@pytest.mark.parametrize(
    "args",
    [
        (NAN, None, 1000, "a", 1000, "a", 1000, "a"),  # zone vacant suppressed
        (1000, "a", 1000, "a", NAN, None, 1000, "a"),  # zone all-unit suppressed
    ],
)
def test_no_comparison_without_both_values(args):
    r = vacant_check.compare(*args)
    assert r["result"] == "no_data"
    assert r["gap"] is None and r["margin_low"] is None and r["margin_high"] is None


def _inputs(hmip_studio=1000.0):
    def long(rows, cols):
        return pd.DataFrame(rows, columns=cols)

    vacant = long(
        [
            ("Z", 1, "studio", 1100.0, "b", 900.0, "a"),
            ("Z", 1, "1br", 1500.0, "a", 1100.0, "a"),
            ("Z", 1, "2br", NAN, None, 1300.0, "a"),
            ("Y", 2, "studio", 900.0, "a", 850.0, "a"),
            ("Y", 2, "1br", 1000.0, "a", 1000.0, "a"),
            ("Y", 2, "2br", 1300.0, "c", 1250.0, "a"),
        ],
        ["zone", "zone_number", "unit", "vacant", "vacant_grade", "occupied", "occupied_grade"],
    )
    vcma = long(
        [
            ("studio", 1000.0, "a", 950.0, "a"),
            ("1br", 1200.0, "a", 1100.0, "a"),
            ("2br", 1500.0, "a", 1300.0, "a"),
        ],
        ["unit", "vacant", "vacant_grade", "occupied", "occupied_grade"],
    )
    allz = long(
        [
            ("Z", 1, "studio", 1000.0, "a"),
            ("Z", 1, "1br", 1150.0, "a"),
            ("Z", 1, "2br", 1400.0, "b"),
            ("Y", 2, "studio", 900.0, "a"),
            ("Y", 2, "1br", 1100.0, "a"),
            ("Y", 2, "2br", 1300.0, "a"),
        ],
        ["zone", "zone_number", "unit", "rent", "grade"],
    )
    acma = long(
        [("studio", 950.0, "a"), ("1br", 1150.0, "a"), ("2br", 1350.0, "a")],
        ["unit", "rent", "grade"],
    )
    hmip_zone = allz.rename(columns={"zone": "area"}).drop(columns="zone_number")
    hmip_zone.loc[0, "rent"] = hmip_studio
    hmip = {"zone": hmip_zone, "cma": acma.copy()}
    zm = pd.DataFrame({"cmhc_neighbourhood": ["N1", "N2", "N3"], "cmhc_zone": ["Z", "Z", "Y"]})
    qm = pd.DataFrame(
        {
            "quartier_id": ["01", "02", "03"],
            "quartier_name": ["A", "B", "C"],
            "cmhc_neighbourhood": ["N1", "N2", "N3"],
            "share": [1.0, 1.0, 1.0],
        }
    )
    rent = pd.DataFrame(
        [
            (q, u, r)
            for q, base in (("01", 1.05), ("02", 0.95), ("03", 0.9))
            for u, r in (("studio", base), ("1br", base), ("2br", NAN if q == "03" else base))
        ],
        columns=["quartier_id", "unit", "ratio"],
    )
    return vacant, vcma, allz, acma, hmip, zm, qm, rent


def test_build_compares_each_island_zone_and_lists_its_neighbourhoods():
    out = vacant_check.build(*_inputs())
    zones = {z["zone"]: z for z in out["zones"]}
    assert [z["zone"] for z in out["zones"]] == ["Z", "Y"]  # by CMHC zone number
    z = zones["Z"]
    assert z["quartiers"] == [{"id": "01", "name": "A"}, {"id": "02", "name": "B"}]
    assert z["by_unit"]["1br"]["result"] == "higher"  # 1.25 vacant vs 1.0 all
    assert z["by_unit"]["2br"]["result"] == "no_data"
    assert z["by_unit"]["studio"]["ours"] == {"min": 0.95, "max": 1.05, "n": 2}
    # a quartier with no estimate for that size isn't in the range
    assert zones["Y"]["by_unit"]["2br"]["ours"] == {"min": None, "max": None, "n": 0}
    assert out["summary"]["1br"] == {"agree": 0, "higher": 1, "lower": 1, "no_data": 0}
    assert out["cma"]["2br"]["premium"] == pytest.approx(1500 / 1350 - 1, abs=1e-3)


def test_build_refuses_all_unit_rents_that_differ_from_the_hmip_export():
    with pytest.raises(ValueError, match="HMIP"):
        vacant_check.build(*_inputs(hmip_studio=1001.0))


def test_build_cross_checks_only_the_zones_it_uses():
    # Off the island the workbook cuts long names short; those zones aren't compared.
    vacant, vcma, allz, acma, hmip, zm, qm, rent = _inputs()
    off = pd.DataFrame(
        [("W-long-name", "studio", 800.0, "a")], columns=["area", "unit", "rent", "grade"]
    )
    hmip["zone"] = pd.concat([hmip["zone"], off], ignore_index=True)
    assert vacant_check.build(vacant, vcma, allz, acma, hmip, zm, qm, rent)["zones"]


def test_build_refuses_a_citywide_premium_at_or_below_zero():
    # /sources says vacant units "asked more" across Montréal; a later survey where they
    # don't must stop the export until that text is looked at again (review, M6c.3).
    vacant, vcma, allz, acma, hmip, zm, qm, rent = _inputs()
    vcma.loc[vcma["unit"] == "studio", "vacant"] = 900.0  # below the CMA average, 950
    with pytest.raises(ValueError, match="premium"):
        vacant_check.build(vacant, vcma, allz, acma, hmip, zm, qm, rent)


def test_build_refuses_a_crosswalk_zone_missing_from_the_table():
    vacant, vcma, allz, acma, hmip, zm, qm, rent = _inputs()
    zm.loc[2, "cmhc_zone"] = "X"
    with pytest.raises(ValueError, match="'X'"):
        vacant_check.build(vacant, vcma, allz, acma, hmip, zm, qm, rent)
