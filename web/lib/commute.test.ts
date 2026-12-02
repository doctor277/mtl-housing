import { describe, expect, it } from "vitest";
import { en, fr } from "@/lib/strings";
import {
  type CampusMeta,
  type CampusResult,
  type CommuteFile,
  buildingOptions,
  buildingSlug,
  campusFeatureProps,
  campusOptions,
  departureWindow,
  searchTimes,
} from "@/lib/commute";

// Clearly fake fixtures (CLAUDE.md): campuses A/B, buildings X/Y.
const both = (name: string) => ({ en: name, fr: `${name} (fr)` });
const dest = (id: string, name: string) => ({
  id,
  name: both(name),
  lat: 0,
  lon: 0,
  access_adjustment_min: 0,
});
const ONE: CampusMeta = { name: both("Campus B"), destinations: [dest("b_x", "Building X")] };
const TWO: CampusMeta = {
  name: both("Campus A"),
  destinations: [dest("a_x", "Building X"), dest("a_y", "Building Y")],
};

const result = (median: number | null, overMax: boolean): CampusResult => ({
  median,
  p10: median,
  p90: median,
  over_max: overMax ? ["median", "p10", "p90"] : [],
  n_points: 10,
  n_unreachable: 0,
  unreachable_share: 0,
  flags: [],
  rule: "fastest_destination",
  by_destination: {},
});

describe("campus picker and departure window", () => {
  it("reads the departure window from the file's meta", () => {
    const meta = {
      analysis_date: "2026-12-01",
      departure_window: { start: "07:30", minutes: 60 },
    } as unknown as CommuteFile["meta"];
    expect(departureWindow(meta, en)).toEqual({ start: "7:30", end: "8:30" });
    // French clock (M5.3b): "7 h 30", with non-breaking spaces.
    expect(departureWindow(meta, fr)).toEqual({ start: "7 h 30", end: "8 h 30" });
    const late = { ...meta, departure_window: { start: "08:45", minutes: 30 } };
    expect(departureWindow(late as CommuteFile["meta"], en)).toEqual({ start: "8:45", end: "9:15" });
  });

  it("lists the campuses present in commute.json, in file order", () => {
    const commute = { meta: { campuses: { udem: TWO, b: ONE } } } as unknown as CommuteFile;
    expect(campusOptions(commute, en)).toEqual([
      { key: "udem", label: "UdeM" },
      { key: "b", label: "Campus B" },
    ]);
  });

  it("gives each campus its own status and median property", () => {
    const props = campusFeatureProps({ a: result(31.4, false), b: result(null, true) }, [
      "a",
      "b",
      "c",
    ]);
    expect(props).toEqual({
      status_a: "ok",
      median_a: 31.4,
      status_b: "over_max",
      status_c: "no_data",
    });
  });

  it("gives each building its own properties too, keyed by building id (M6c.2)", () => {
    const a = { ...result(20, false), by_destination: { a_x: { ...result(22.5, false), fastest_share: 1 }, a_y: { ...result(null, true), fastest_share: 0 } } };
    expect(campusFeatureProps({ a }, ["a"])).toEqual({
      status_a: "ok",
      median_a: 20,
      status_a_x: "ok",
      median_a_x: 22.5,
      status_a_y: "over_max",
    });
  });
});

describe("buildings (M6c.2)", () => {
  const meta = { campuses: { a: TWO, b: ONE } } as unknown as CommuteFile["meta"];

  it("names a building in the URL by its id without the campus, dashes for underscores", () => {
    expect(buildingSlug("udem", "udem_roger_gaudry")).toBe("roger-gaudry");
    expect(buildingSlug("udem", "udem_jean_brillant")).toBe("jean-brillant");
  });

  it("offers a choice only for a campus with more than one building, in file order", () => {
    expect(buildingOptions(meta, "a").map((b) => [b.slug, b.id])).toEqual([
      ["x", "a_x"],
      ["y", "a_y"],
    ]);
    expect(buildingOptions(meta, "b")).toEqual([]);
    expect(buildingOptions(meta, "missing")).toEqual([]);
  });

  it("uses the chosen building's own times and flags, else the campus's (fastest)", () => {
    const y = { ...result(41, false), flags: ["many_unreachable"], unreachable_share: 0.2, fastest_share: 0 };
    const r = { ...result(30, false), by_destination: { a_y: y } };
    expect(searchTimes(r, null)).toBe(r);
    expect(searchTimes(r, "a_y")).toBe(y);
    expect(searchTimes(r, "a_x")).toBeUndefined();
    expect(searchTimes(undefined, "a_y")).toBeUndefined();
  });
});
