// M6a.2: the brand and the first screen's commute ripple. Fake data: campus "z", quartiers "a"–"c".
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { WORDMARK } from "../app/_site/Wordmark";
import { BRAND_COLOUR, NEUTRAL_COLOUR, PAPER_COLOUR } from "./brand";
import { type CommuteFile, rippleCount, rippleMedians } from "./commute";
import { getStrings } from "./strings";

const css = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");

describe("brand", () => {
  it("the colours MapLibre draws with are the CSS tokens", () => {
    expect(css).toContain(`--color-brand: ${BRAND_COLOUR};`);
    expect(css).toContain(`--color-paper: ${PAPER_COLOUR};`);
    expect(css).toContain(`--color-line: ${NEUTRAL_COLOUR};`);
  });

  it("the wordmark reads as the site's name in both languages", () => {
    for (const lang of ["fr", "en"] as const) {
      expect(`${WORDMARK.first} ${WORDMARK.tag}`).toBe(getStrings(lang).siteName);
    }
  });
});

describe("commute ripple", () => {
  const commute = {
    results: {
      a: { z: { median: 12.4 } },
      b: { z: { median: null } }, // over the trip limit or no data: no median, never lit
      c: { z: { median: 47.6 } },
    },
  } as unknown as CommuteFile;

  it("keeps the neighbourhoods that have a median", () => {
    expect(rippleMedians(commute, "z")).toEqual([12.4, 47.6]);
    expect(rippleMedians(commute, "other")).toEqual([]);
  });

  it("counts within the max as the shortlist does (rounded minutes)", () => {
    // shortlist.ts: Math.round(median) <= max, i.e. median < max + 0.5.
    expect(rippleCount([44.6, 45.4], 45)).toBe(2);
    expect(rippleCount([45.5], 45)).toBe(0);
    expect(rippleCount([45.4, 45.5, 60], 45)).toBe(1);
  });

  it("says one neighbourhood, not one neighbourhoods (owner, M6a.2)", () => {
    const en = getStrings("en").home.ripple;
    const fr = getStrings("fr").home.ripple;
    expect(en.count(1, 20, "UdeM")).toBe("1 neighbourhood within 20 min of UdeM");
    expect(en.count(46, 45, "UdeM")).toBe("46 neighbourhoods within 45 min of UdeM");
    expect(fr.count(1, 20, "UdeM")).toBe("1 quartier à 20 min ou moins de l’UdeM");
    expect(fr.count(46, 45, "McGill")).toBe("46 quartiers à 45 min ou moins de McGill");
  });
});
