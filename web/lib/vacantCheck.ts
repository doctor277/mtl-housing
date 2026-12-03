// The check of our rent pattern against CMHC's asking rents, zone by zone (M6c.3,
// public/data/vacant_check.json, written by `python -m mtlhousing vacant-check`). Shown on
// /sources only: it changes no estimate. Method in docs/methodology.md, "Checked against asking
// rents".

import type { Localized } from "./localized";

export const CHECK_UNITS = ["studio", "1br", "2br"] as const;
export type CheckUnit = (typeof CHECK_UNITS)[number];
export type CheckResult = "agree" | "higher" | "lower" | "no_data";

export interface ZoneUnitCheck {
  /** Zone vacant-unit rent ÷ CMA vacant-unit rent; null when either is suppressed. */
  vacant_ratio: number | null;
  /** Zone average rent ÷ CMA average rent (what our estimates use); null when suppressed. */
  all_ratio: number | null;
  /** vacant_ratio ÷ all_ratio − 1, as a share; null without both. */
  gap: number | null;
  /** The gaps CMHC's grades allow (about 95%) run from margin_low to margin_high, as shares:
   * not the same distance on each side (the margin is symmetric on a log scale). */
  margin_low: number | null;
  margin_high: number | null;
  result: CheckResult;
  /** The range of the ratios our estimates in this zone use, and how many have one. */
  ours: { min: number | null; max: number | null; n: number };
}

export interface VacantCheckFile {
  meta: {
    survey: string;
    published: string;
    units: CheckUnit[];
    sources: Localized[];
  };
  cma: Record<CheckUnit, { vacant_grade: string; all_grade: string; premium: number }>;
  zones: {
    zone: string;
    number: number;
    quartiers: { id: string; name: string }[];
    by_unit: Record<CheckUnit, ZoneUnitCheck>;
  }[];
  summary: Record<CheckUnit, Record<CheckResult, number>>;
}

export interface Finding {
  /** CMHC's zone name, as CMHC writes it. */
  zone: string;
  /** The city's neighbourhoods in that zone. */
  quartiers: string[];
  /** The sizes with that result, in the site's order. */
  cells: { unit: CheckUnit; gap: number; low: number; high: number }[];
}

/** The zones where asking rents are relatively higher (or lower) than the average rents our
 * estimates use, for at least one size, by CMHC zone number; one entry per zone. */
export function findings(file: VacantCheckFile, result: "higher" | "lower"): Finding[] {
  return [...file.zones]
    .sort((a, b) => a.number - b.number)
    .flatMap((z) => {
      const cells = CHECK_UNITS.flatMap((unit) => {
        const c = z.by_unit[unit];
        return c.result === result && c.gap !== null && c.margin_low !== null && c.margin_high !== null
          ? [{ unit, gap: c.gap, low: c.margin_low, high: c.margin_high }]
          : [];
      });
      return cells.length ? [{ zone: z.zone, quartiers: z.quartiers.map((q) => q.name), cells }] : [];
    });
}

/** How many zone-size pairs got each result, over the site's three sizes. */
export function totals(file: VacantCheckFile): Record<CheckResult, number> {
  const out: Record<CheckResult, number> = { agree: 0, higher: 0, lower: 0, no_data: 0 };
  for (const z of file.zones) for (const unit of CHECK_UNITS) out[z.by_unit[unit].result]++;
  return out;
}
