"""Stop corrections (M6a): one stop moved to its OSM position, everything else byte for byte,
and a loud stop when a refreshed feed no longer matches. Fake feeds use stops "A" and "B"."""

import csv
import io
import zipfile

import pytest

from mtlhousing import config, gtfs_corrections

HEADER = "stop_id,stop_name,stop_lat,stop_lon,location_type\r\n"
ROWS = 'A,Stop A,  45.100000, -73.100000,0\r\nB,"Stop B, north",  45.200000, -73.200000,0\r\n'


def fake_zip(path, stops=HEADER + ROWS):
    with zipfile.ZipFile(path, "w") as z:
        z.writestr(zipfile.ZipInfo("agency.txt", (2026, 1, 1, 0, 0, 0)), "agency_id\r\nX\r\n")
        z.writestr(
            zipfile.ZipInfo("stops.txt", (2026, 1, 1, 0, 0, 0)),
            b"\xef\xbb\xbf" + stops.encode("utf-8"),
        )
    return path


def corrections_csv(path, gtfs_lat="45.100000", stop="A"):
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(gtfs_corrections.COLUMNS)
        w.writerow(
            ["rem", stop, gtfs_lat, "-73.100000", "45.1001", "-73.1002", "OSM node 1", "fake"]
        )
    return path


def test_only_the_corrected_row_changes(tmp_path):
    src = fake_zip(tmp_path / "rem.zip")
    feeds = gtfs_corrections.prepared_feeds(
        {"rem": src}, corrections_csv(tmp_path / "c.csv"), tmp_path / "out"
    )
    out = feeds["rem"]
    assert out == tmp_path / "out" / "rem.zip"
    with zipfile.ZipFile(src) as a, zipfile.ZipFile(out) as b:
        assert a.namelist() == b.namelist()
        assert a.read("agency.txt") == b.read("agency.txt")
        assert b.read("stops.txt") == (
            b"\xef\xbb\xbf"
            + (HEADER + "A,Stop A,45.1001,-73.1002,0\r\n" + ROWS.split("\r\n", 1)[1]).encode()
        )


def test_feeds_without_corrections_are_used_as_downloaded(tmp_path):
    src = fake_zip(tmp_path / "stm.zip")
    feeds = gtfs_corrections.prepared_feeds(
        {"stm": src}, corrections_csv(tmp_path / "c.csv"), tmp_path / "out"
    )
    assert feeds == {"stm": src}


def test_a_moved_stop_stops_the_run(tmp_path):
    # The publisher moved the stop since the correction was written: re-check, don't overwrite.
    src = fake_zip(tmp_path / "rem.zip")
    with pytest.raises(ValueError, match="stop A is now at 45.1, -73.1, not at the 45.3"):
        gtfs_corrections.prepared_feeds(
            {"rem": src}, corrections_csv(tmp_path / "c.csv", gtfs_lat="45.3"), tmp_path / "out"
        )


def test_a_missing_stop_stops_the_run(tmp_path):
    src = fake_zip(tmp_path / "rem.zip")
    with pytest.raises(ValueError, match=r"stop\(s\) \['Z'\] .* are not in the feed"):
        gtfs_corrections.prepared_feeds(
            {"rem": src}, corrections_csv(tmp_path / "c.csv", stop="Z"), tmp_path / "out"
        )


def test_the_corrected_copy_is_reused_until_the_feed_changes(tmp_path):
    src = fake_zip(tmp_path / "rem.zip")
    c = corrections_csv(tmp_path / "c.csv")
    out = gtfs_corrections.prepared_feeds({"rem": src}, c, tmp_path / "out")["rem"]
    first = out.read_bytes()
    out.write_bytes(b"stale")  # would be kept if the stamp still matches
    gtfs_corrections.prepared_feeds({"rem": src}, c, tmp_path / "out")
    assert out.read_bytes() == b"stale"
    fake_zip(src, HEADER + ROWS + "C,Stop C,45.3,-73.3,0\r\n")  # the feed changes
    gtfs_corrections.prepared_feeds({"rem": src}, c, tmp_path / "out")
    assert out.read_bytes() not in (b"stale", first)


def test_the_committed_corrections_cite_osm_and_stay_close():
    rows = gtfs_corrections.load_corrections()
    assert [(r["feed"], r["stop_id"]) for r in rows] == [("rem", "STA_ZCD_BT_QUAI_02_DSO")]
    for r in rows:
        assert "OSM node" in r["source"]
        # A correction moves a stop to where it is, nearby; never across town.
        dlat = (float(r["lat"]) - float(r["gtfs_lat"])) * 111_320
        dlon = (float(r["lon"]) - float(r["gtfs_lon"])) * 111_320 * 0.70
        assert (dlat**2 + dlon**2) ** 0.5 < 150


def test_stale_r5_working_copies_are_removed(tmp_path):
    # M6a: r5py reused its cached copy of rem.zip, so the corrected feed never reached R5.
    from mtlhousing import travel_times

    inputs, cache = tmp_path / "in", tmp_path / "cache"
    inputs.mkdir()
    cache.mkdir()
    (inputs / "rem.zip").write_bytes(b"corrected feed")
    (inputs / "stm.zip").write_bytes(b"same feed")
    (inputs / "new.zip").write_bytes(b"never copied yet")
    (cache / "rem.zip").write_bytes(b"original feed!")  # same size, other content
    (cache / "stm.zip").write_bytes(b"same feed")
    replaced = travel_times.sync_r5_working_copies(
        [inputs / "rem.zip", inputs / "stm.zip", inputs / "new.zip"], cache
    )
    assert replaced == ["rem.zip"]
    assert not (cache / "rem.zip").exists()  # r5py copies the current file again
    assert (cache / "stm.zip").read_bytes() == b"same feed"  # identical copy kept


@pytest.mark.java
@pytest.mark.skipif(not config.GTFS_FEEDS["rem"].exists(), reason="GTFS feeds not downloaded")
def test_the_network_r5_builds_has_the_corrected_des_sources_platform_2():
    # The proof the owner asked for (M6a): read the platform's position out of the built network.
    from mtlhousing import travel_times
    from mtlhousing.r5py_setup import import_r5py

    network = travel_times.build_network(import_r5py())
    transit = network._transport_network.transitLayer
    ids = [str(s) for s in transit.stopIdForIndex]
    (index,) = [i for i, s in enumerate(ids) if s.endswith(":STA_ZCD_BT_QUAI_02_DSO")]
    vertex = network._transport_network.streetLayer.vertexStore.getCursor(
        transit.streetVertexForStop.get(index)
    )
    assert vertex.getLat() == pytest.approx(45.4771008, abs=1e-6)
    assert vertex.getLon() == pytest.approx(-73.791099, abs=1e-6)


@pytest.mark.skipif(not config.GTFS_FEEDS["rem"].exists(), reason="GTFS feeds not downloaded")
def test_the_real_rem_feed_gets_only_des_sources_platform_2_moved(tmp_path):
    out = gtfs_corrections.prepared_feeds(out_dir=tmp_path)["rem"]
    with zipfile.ZipFile(config.GTFS_FEEDS["rem"]) as a, zipfile.ZipFile(out) as b:
        assert a.namelist() == b.namelist()
        for name in a.namelist():
            if name != "stops.txt":
                assert a.read(name) == b.read(name)
        before = a.read("stops.txt").decode("utf-8-sig").splitlines()
        after = b.read("stops.txt").decode("utf-8-sig").splitlines()
    changed = [(x, y) for x, y in zip(before, after, strict=True) if x != y]
    assert len(changed) == 1
    row = next(csv.reader(io.StringIO(changed[0][1])))
    assert row[0] == "STA_ZCD_BT_QUAI_02_DSO"
    assert (row[2], row[3]) == ("45.4771008", "-73.791099")
