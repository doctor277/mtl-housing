import { describe, expect, it } from "vitest";
import { LISTING_LINKS, OFFICIAL_HOSTS } from "./listingCheck";
import { en, fr } from "./strings";

describe("how to check a listing (M6c.3)", () => {
  it("links only to official sites, over https, a page in each language", () => {
    for (const [id, pages] of Object.entries(LISTING_LINKS)) {
      const urls = [pages.en, pages.fr].map((u) => new URL(u));
      for (const u of urls) {
        expect(u.protocol, id).toBe("https:");
        expect(OFFICIAL_HOSTS as readonly string[], id).toContain(u.host);
      }
      expect(pages.en, id).not.toBe(pages.fr);
    }
  });

  it("names each linked page in both languages", () => {
    const ids = Object.keys(LISTING_LINKS).sort();
    expect(Object.keys(en.checkListing.links).sort()).toEqual(ids);
    expect(Object.keys(fr.checkListing.links).sort()).toEqual(ids);
  });
});
