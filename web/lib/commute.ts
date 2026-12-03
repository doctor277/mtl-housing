import { inLang, type Localized } from "./localized";
import type { Strings } from "./strings";

// Types for web/public/data/commute.json (written by pipeline/src/mtlhousing/export.py)
// and the join used by the map. A null time listed in `over_max` means "more than
// meta.max_trip_min"; any other null means "no data".

export type TimeStat = "median" | "p10" | "p90";

export interface TimeBlock {
  median: number | null;
  p10: number | null;
  p90: number | null;
  over_max: TimeStat[];
}

export interface DestinationResult extends TimeBlock {
  n_unreachable: number;
  /** The building's own share of homes it can't reach in time, and its own flags (M6c.2). */
  unreachable_share: number | null;
  fastest_share: number | null;
  flags: string[];
}

export interface CampusResult extends TimeBlock {
  n_points: number;
  n_unreachable: number;
  unreachable_share: number | null;
  flags: string[];
  rule: "fastest_destination";
  by_destination: Record<string, DestinationResult>;
}

export interface CampusMeta {
  name: Localized;
  destinations: {
    id: string;
    name: Localized;
    lat: number;
    lon: number;
    access_adjustment_min: number;
  }[];
}

export interface CommuteFile {
  meta: {
    analysis_date: string;
    departure_window: { start: string; minutes: number };
    max_trip_min: number;
    walk_speed_kmh: number;
    /** The schedule feeds routed on, with their service periods (ISO dates). */
    gtfs_feeds: { name: string; version: string | null; start: string; end: string }[];
    /** OpenStreetMap data date (ISO timestamp). */
    osm_date: string;
    /** Areas left out of the commute statistics, with the pipeline's reason. */
    out_of_scope: { area: string; reason: Localized }[];
    /** Attribution texts written by the pipeline (DATA_SOURCES.md wording), both languages. */
    sources: Localized[];
    campuses: Record<string, CampusMeta>;
    [key: string]: unknown;
  };
  results: Record<string, Record<string, CampusResult | undefined>>;
}

/** Flat properties for the map layer: numbers only where they exist. */
export function featureProps(result: TimeBlock | undefined): Record<string, unknown> {
  if (!result) return { status: "no_data" };
  if (result.median !== null) return { status: "ok", median: result.median };
  return { status: result.over_max.includes("median") ? "over_max" : "no_data" };
}

/** Per-campus properties for one quartier: status_<campus> and median_<campus>, and the same
 * for each of its buildings, keyed by building id (status_<building>, M6c.2). */
export function campusFeatureProps(
  results: Record<string, CampusResult | undefined> | undefined,
  campusIds: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of campusIds) {
    const r = results?.[c];
    for (const [k, v] of Object.entries(featureProps(r))) out[`${k}_${c}`] = v;
    for (const [d, b] of Object.entries(r?.by_destination ?? {})) {
      for (const [k, v] of Object.entries(featureProps(b))) out[`${k}_${d}`] = v;
    }
  }
  return out;
}

/** A building as the results' building choice names it in the URL (M6c.2): its id without
 * the campus prefix, dashes for underscores ("udem_roger_gaudry" -> "roger-gaudry"). */
export function buildingSlug(campus: string, destinationId: string): string {
  const own = destinationId.startsWith(`${campus}_`) ? destinationId.slice(campus.length + 1) : destinationId;
  return own.replaceAll("_", "-");
}

export interface BuildingOption {
  slug: string;
  id: string;
  name: Localized;
}

/** The buildings a search can pick for a campus, in file order (M6c.2: UdeM's two). A campus
 * with one building has no choice: empty. */
export function buildingOptions(meta: CommuteFile["meta"], campus: string): BuildingOption[] {
  const dests = meta.campuses?.[campus]?.destinations ?? [];
  if (dests.length < 2) return [];
  return dests.map((d) => ({ slug: buildingSlug(campus, d.id), id: d.id, name: d.name }));
}

/** The times a search uses for one neighbourhood: the picked building's own (M6c.2), else the
 * campus's, which are to whichever building each home reaches first. */
export function searchTimes(
  result: CampusResult | undefined,
  buildingId: string | null,
): CampusResult | DestinationResult | undefined {
  if (!result || buildingId === null) return result;
  return result.by_destination[buildingId];
}

/** Every neighbourhood's median to one campus, for the first screen's commute ripple and its
 * count (M6a.2). Neighbourhoods without a median (no data, or over the trip limit) are left
 * out: the ripple never lights them. */
export function rippleMedians(commute: CommuteFile, campus: string): number[] {
  return Object.values(commute.results)
    .map((r) => r[campus]?.median)
    .filter((m): m is number => typeof m === "number");
}

/** How many medians are within a max commute, by the shortlist's rule (rounded minutes:
 * Math.round(m) <= max, i.e. m < max + 0.5), which is also where the map's classes break. */
export function rippleCount(medians: number[], max: number): number {
  return medians.filter((m) => m < max + 0.5).length;
}

/** How many neighbourhoods the ripple draws as "no commute data" for one campus (M6c.1): those
 * with residents but no median that aren't over the trip limit (the pipeline's
 * og_image.hero_median). Over the trip limit counts as over the max; the park nobody lives in
 * has its own look (owner, #26). */
export function rippleNoData(commute: CommuteFile, residentIds: string[], campus: string): number {
  return residentIds.filter((id) => {
    const r = commute.results[id]?.[campus];
    return !r || (r.median === null && !r.over_max.includes("median"));
  }).length;
}

/** Campuses present in commute.json, in file order, with short labels ("UdeM"). */
export function campusOptions(commute: CommuteFile, s: Strings): { key: string; label: string }[] {
  return Object.entries(commute.meta.campuses).map(([key, c]) => ({
    key,
    label: s.commute.campusShort(key, inLang(c.name, s.lang)),
  }));
}

/** Start and end of the departure window from commute.json meta, in the language's clock
 * format: "7:30" and "8:30", or "7 h 30" and "8 h 30". */
export function departureWindow(meta: CommuteFile["meta"], s: Strings): { start: string; end: string } {
  const [h, m] = meta.departure_window.start.split(":").map(Number);
  const start = h * 60 + m;
  return { start: s.format.clock(start), end: s.format.clock(start + meta.departure_window.minutes) };
}
