import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { en, fr } from "./strings";
import { CHECK_UNITS, findings, totals, type VacantCheckFile } from "./vacantCheck";

const cell = (result: "agree" | "higher" | "lower" | "no_data", gap: number | null = null) => ({
  vacant_ratio: gap === null ? null : 1,
  all_ratio: gap === null ? null : 1,
  gap,
  margin_low: gap === null ? null : -0.15,
  margin_high: gap === null ? null : 0.2,
  result,
  ours: { min: null, max: null, n: 0 },
});

// Clearly fake zones (CLAUDE.md): "Z" and "Y".
const file = {
  meta: { survey: "October 2025", published: "2025-12-11", units: ["studio", "1br", "2br"], sources: [] },
  cma: {},
  zones: [
    {
      zone: "Y",
      number: 2,
      quartiers: [{ id: "02", name: "B" }],
      by_unit: { studio: cell("lower", -0.3), "1br": cell("agree", 0.05), "2br": cell("no_data") },
    },
    {
      zone: "Z",
      number: 1,
      quartiers: [
        { id: "01", name: "A" },
        { id: "03", name: "C" },
      ],
      by_unit: { studio: cell("agree", 0), "1br": cell("higher", 0.4), "2br": cell("lower", -0.25) },
    },
  ],
  summary: {},
} as unknown as VacantCheckFile;

describe("vacant-unit check (M6c.3)", () => {
  it("lists the zones that differ once each, by CMHC zone number, with their neighbourhoods", () => {
    expect(findings(file, "lower")).toEqual([
      { zone: "Z", quartiers: ["A", "C"], cells: [{ unit: "2br", gap: -0.25, low: -0.15, high: 0.2 }] },
      { zone: "Y", quartiers: ["B"], cells: [{ unit: "studio", gap: -0.3, low: -0.15, high: 0.2 }] },
    ]);
    expect(findings(file, "higher").map((f) => [f.zone, f.cells.map((c) => c.unit)])).toEqual([["Z", ["1br"]]]);
  });

  it("puts a zone's sizes with the same result on one line, in the site's order", () => {
    const two = structuredClone(file);
    two.zones[1].by_unit.studio = cell("lower", -0.2);
    expect(findings(two, "lower")[0].cells.map((c) => c.unit)).toEqual(["studio", "2br"]);
  });

  it("the old-lease limitation says what the check found, from its zone counts (owner, #28)", () => {
    const say = (h: number, l: number) => [en, fr].map((s) => s.sources.limits.oldLeases.text("October 2025", h, l));
    const [en0, fr0] = say(0, 6);
    expect(en0).toContain("no zone has asking rents relatively higher than our pattern");
    expect(en0).toContain("in 6 zones, they’re relatively lower, so our estimates there may be high");
    expect(fr0).toContain("aucune zone n’a des loyers demandés relativement plus élevés");
    expect(fr0).toContain("dans 6 zones, ils sont relativement plus bas");
    const [en1] = say(1, 0);
    expect(en1).toContain("in 1 zone, asking rents are relatively higher");
    expect(en1).toContain("none has them relatively lower");
    for (const t of [en0, fr0, en1]) expect(t).not.toMatch(/Plateau|Rosemont|West Island|Ouest-de-l’Île/);
  });

  it("counts every zone and size once", () => {
    expect(totals(file)).toEqual({ agree: 2, higher: 1, lower: 2, no_data: 1 });
  });

  it("the committed file: its summary matches its zones, for the site's three sizes", () => {
    const real = JSON.parse(
      readFileSync(fileURLToPath(new URL("../public/data/vacant_check.json", import.meta.url)), "utf8"),
    ) as VacantCheckFile;
    expect(real.meta.units).toEqual([...CHECK_UNITS]);
    for (const unit of CHECK_UNITS) {
      const counted = { agree: 0, higher: 0, lower: 0, no_data: 0 };
      for (const z of real.zones) counted[z.by_unit[unit].result]++;
      expect(counted).toEqual(real.summary[unit]);
    }
    const t = totals(real);
    expect(t.agree + t.higher + t.lower + t.no_data).toBe(real.zones.length * CHECK_UNITS.length);
    // Each result on the right side of its bounds, which aren't symmetric (review, M6c.3).
    for (const z of real.zones) {
      for (const unit of CHECK_UNITS) {
        const c = z.by_unit[unit];
        if (c.result === "no_data") continue;
        const [gap, low, high] = [c.gap!, c.margin_low!, c.margin_high!];
        expect(low < 0 && high > 0 && -low < high, `${z.zone} ${unit}`).toBe(true);
        const side = gap < low ? "lower" : gap > high ? "higher" : "agree";
        // Rounded to 3 decimals: a gap equal to its bound may sit either side of it.
        if (gap !== low && gap !== high) expect(c.result, `${z.zone} ${unit}`).toBe(side);
      }
    }
  });
});
