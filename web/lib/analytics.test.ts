// M6c.1: analytics events carry the path only (fake URLs).
import { describe, expect, it } from "vitest";
import { pathOnly } from "./analytics";

describe("analytics", () => {
  it("strips the query string and the fragment", () => {
    expect(
      pathOnly({ type: "pageview" as const, url: "https://example.test/en/results?campus=z&budget=1&max=45#hood-a" }),
    ).toEqual({ type: "pageview", url: "https://example.test/en/results" });
  });

  it("leaves a bare path as it is", () => {
    expect(pathOnly({ type: "event" as const, url: "https://example.test/" }).url).toBe("https://example.test/");
  });
});
