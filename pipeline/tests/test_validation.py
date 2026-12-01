import pandas as pd
import pytest

from mtlhousing import config, validation


@pytest.mark.parametrize(
    ("google", "tol"),
    [(7, 5.0), (31, 5.0), (33.4, 5.01), (40, 6.0), (60, 9.0)],
)
def test_tolerance_is_max_of_5_min_and_15_percent(google, tol):
    assert validation.tolerance_min(google) == pytest.approx(tol)


def test_implied_adjustment():
    assert validation.implied_adjustment(7, 5.84) == 1.2
    assert validation.implied_adjustment(7, 8.5) == -1.5


def test_walk_routes_calibrate_every_adjusted_building():
    # Every access adjustment has a platform -> entrance walk route behind it (a walk route
    # without an adjustment is fine: McGill's matched R5 within its range).
    walk_dests = set()
    for campus in config.CAMPUSES:
        routes = validation.load_routes(validation.routes_csv(campus))
        walk_dests |= set(routes.loc[routes["kind"] == "walk", "destination_id"])
    assert set(config.ACCESS_ADJUSTMENT_MIN) <= walk_dests


def test_walk_target_uses_the_platform_target_when_google_is_a_lower_bound():
    assert validation.walk_target(7, float("nan")) == 7.0  # UdeM: Google's walk is the target
    assert validation.walk_target(3, 4.5) == 4.5  # Concordia: street entrance + 1-2 min
    # Concordia's configured adjustment follows from the target, not from Google's raw 3 min.
    assert validation.implied_adjustment(validation.walk_target(3, 4.5), 2.87) == pytest.approx(
        config.ACCESS_ADJUSTMENT_MIN["concordia_sgw_hall"], abs=0.05
    )


@pytest.mark.parametrize("campus", ["mcgill", "concordia_sgw"])
def test_lower_bound_walks_carry_a_platform_target(campus):
    routes = validation.load_routes(validation.routes_csv(campus))
    walks = routes[routes["kind"] == "walk"]
    assert walks["walk_target_min"].notna().all()
    assert (walks["walk_target_min"] > walks["google_min"]).all()


def test_verdict_edges():
    assert validation.verdict(36.0, 31) == "pass"  # exactly +5
    assert validation.verdict(36.1, 31) == "fail"
    assert validation.verdict(25.9, 31) == "fail"  # too fast fails too
    assert validation.verdict(69.0, 60) == "pass"  # 15% = 9
    assert validation.verdict(float("nan"), 60) == "no_result"
    assert validation.verdict(30.0, None) == ""


@pytest.mark.parametrize("campus", list(config.CAMPUSES))
def test_routes_csv_is_well_formed(campus):
    routes = validation.load_routes(validation.routes_csv(campus))
    assert set(routes["kind"]) <= {"transit", "walk"}
    own = {d.id for d in config.CAMPUSES[campus].destinations}
    assert set(routes["destination_id"]) <= own
    transit = routes[routes["kind"] == "transit"]
    assert transit[["lat", "lon"]].notna().all().all()
    lo_lon, lo_lat, hi_lon, hi_lat = config.BBOX
    assert transit["lat"].between(lo_lat, hi_lat).all()
    assert transit["lon"].between(lo_lon, hi_lon).all()
    walk = routes[routes["kind"] == "walk"]
    assert len(walk) >= 1 and walk["gtfs_stop_ids"].notna().all()
    # Google times are collected by hand (VALIDATION.md); every route must have one.
    assert routes["google_min"].notna().all() and routes["google_min"].gt(0).all()


@pytest.mark.skipif(
    not all(p.exists() for p in config.GTFS_FEEDS.values()), reason="GTFS feeds not downloaded"
)
@pytest.mark.parametrize("campus", list(config.CAMPUSES))
def test_walk_routes_start_at_real_gtfs_stops(campus):
    routes = validation.load_routes(validation.routes_csv(campus))
    names = validation.gtfs_names()
    for refs in routes.loc[routes["kind"] == "walk", "gtfs_stop_ids"]:
        for ref in refs.split("|"):
            feed, sid = ref.split(":", 1)
            assert sid in names[feed][1], ref


def test_load_routes_rejects_unknown_destination(tmp_path):
    p = tmp_path / "r.csv"
    pd.DataFrame(
        [{"route": "1", "kind": "transit", "destination_id": "nope", "google_min": 1}]
    ).to_csv(p, index=False)
    with pytest.raises(ValueError, match="nope"):
        validation.load_routes(p)


def test_describe_itinerary_names_lines_and_stops():
    td = pd.Timedelta
    legs = pd.DataFrame(
        [
            {"segment": 0, "transport_mode": "TransportMode.WALK", "travel_time": td(minutes=9),
             "wait_time": td(0), "feed": None, "route_id": None, "start_stop_id": None,
             "end_stop_id": None},
            {"segment": 1, "transport_mode": "TransportMode.SUBWAY",
             "travel_time": td(minutes=6), "wait_time": td(minutes=1), "feed": "stm",
             "route_id": "2", "start_stop_id": "stm:A", "end_stop_id": "B"},
        ]
    )  # fmt: skip
    names = {"stm": ({"2": "2"}, {"A": ("Laurier", 0, 0), "B": ("Jean-Talon", 0, 0)})}
    assert (
        validation.describe_itinerary(legs, names)
        == "walk 9 ; metro 2 Laurier -> Jean-Talon (wait 1)"
    )


def test_out_of_sample_routes_are_well_formed():
    # M6a: committed alone before any R5 run; every route is transit, to a known building,
    # with no exo trip (owner: exo is tested in M6b, the pinned exo feed is older).
    routes = validation.load_routes(validation.OUT_OF_SAMPLE_ROUTES)
    assert list(routes["route"]) == ["O1", "O2", "O3", "O4"]
    assert set(routes["kind"]) == {"transit"}
    assert routes[["lat", "lon", "google_min", "google_alt_min"]].notna().all().all()
    assert not routes["google_route"].str.contains("exo|train", case=False).any()
    assert {validation.campus_of(d) for d in routes["destination_id"]} == {
        "udem",
        "mcgill",
        "concordia_sgw",
    }


def test_a_batch_is_computed_once_and_a_single_route_is_reference_only(tmp_path, monkeypatch):
    # M6a: batch 1 stays as computed; O3's re-run after the stop correction is reference only.
    committed, elsewhere = tmp_path / "validation", tmp_path / "interim"
    committed.mkdir()
    elsewhere.mkdir()
    monkeypatch.setattr(validation, "VALIDATION_DIR", committed)
    done, todo = committed / "b1_results.csv", committed / "b2_results.csv"
    done.write_text("route\n")
    monkeypatch.setitem(validation.OUT_OF_SAMPLE_BATCHES, 1, (committed / "b1.csv", done))
    monkeypatch.setitem(validation.OUT_OF_SAMPLE_BATCHES, 2, (committed / "b2.csv", todo))
    with pytest.raises(SystemExit, match="kept as computed"):
        validation.out_of_sample_target(1)
    # pr-reviewer: --out must not reach a committed result either (batch 2 into batch 1's file).
    with pytest.raises(SystemExit, match="kept as computed"):
        validation.out_of_sample_target(2, out=done)
    assert validation.out_of_sample_target(2) == (committed / "b2.csv", todo)
    with pytest.raises(SystemExit, match="reference only"):
        validation.out_of_sample_target(1, route="O3")
    ref = elsewhere / "o3_reference.csv"
    assert validation.out_of_sample_target(1, "O3", ref) == (committed / "b1.csv", ref)
    ref.write_text("route\n")  # a reference run elsewhere can be re-run
    assert validation.out_of_sample_target(1, "O3", ref) == (committed / "b1.csv", ref)


def test_batch_2_routes_are_well_formed():
    routes = validation.load_routes(validation.OUT_OF_SAMPLE_BATCHES[2][0])
    assert list(routes["route"]) == ["P1", "P2", "P3", "P4"]
    assert set(routes["kind"]) == {"transit"}
    assert routes[["lat", "lon", "google_min", "google_alt_min"]].notna().all().all()
    assert not routes["google_route"].str.contains("exo|train", case=False).any()


def test_results_go_to_the_committed_csv_or_to_the_given_path(tmp_path, monkeypatch):
    # M5.5 pr-reviewer: `validate` crashed when the results were written (both cases).
    monkeypatch.setattr(validation, "VALIDATION_DIR", tmp_path / "validation")
    df = pd.DataFrame({"route": ["1"], "verdict": ["pass"]})  # fake row
    assert validation.write_results(df, "z") == tmp_path / "validation" / "z_results.csv"
    other = tmp_path / "refresh" / "validate_z.csv"
    assert validation.write_results(df, "z", other) == other
    for path in (tmp_path / "validation" / "z_results.csv", other):
        assert path.read_bytes() == b"route,verdict\n1,pass\n"
