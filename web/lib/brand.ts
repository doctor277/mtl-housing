// The brand colour (M6a.2, owner: option B), for the places CSS can't reach: the commute
// ripple's campus pin is drawn by MapLibre. Same value as --color-brand in app/globals.css
// (checked by brand.test.ts).
export const BRAND_COLOUR = "#6b2d72";
/** The page background (--color-paper), the ripple map's background. */
export const PAPER_COLOUR = "#f8fafc";
/** The ripple's island where nothing is lit (--color-line): not reached yet, or over the max
 * (Impeccable, M6a.2). No commute data is NO_DATA_COLOUR, and the park nobody lives in is
 * NO_RESIDENTS_COLOUR with a dashed outline, as on the results map (M6c.1). */
export const NEUTRAL_COLOUR = "#e2e8f0";
