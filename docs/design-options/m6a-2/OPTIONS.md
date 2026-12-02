# M6a.2 identity: options for the owner to pick

Prepared on 2026-12-01 (night) with Impeccable (`shape`, then the `colorize`, `typeset` and
`animate` references), on branch `m6a-2-design`. **Nothing is built.** The screenshots are the
real production pages at 390 × 844 with the option applied in the browser only
([`mock.js`](mock.js)). Pick a wordmark-and-colour option, then say yes or no to the hero map and
the motion plan; the build is a separate step.

**Assumption (Impeccable's interview was skipped):** you were away, and your brief was precise,
so these options stand in for the interview round. Correct anything that's off.

## The constraint both options respect

The map's colours carry data. Rent runs blue → orange-brown (`#2166ac` … `#6a2d05`), commute
time green → red (`#1a9850` … `#d73027`, then `#7f0000` over the maximum). So the accent is a
**brand colour only**: it appears in the wordmark and a 3 px rule at the top of every page, and
**never** in the map, the legend, the cards, buttons, links or focus rings (those keep their
current ink, blue and focus-blue roles). One family stays: Public Sans, as now.

| | Accent | On the page background | Closest map colour | Risk |
|---|---|---|---|---|
| **A, brick** (your suggestion) | `#a23b2a` | 6.3 : 1 (AA) | `#7f0000`, commute "over max" (ΔE 16) | Reads as the same family as the commute reds and the rent browns; fine in the header, wrong anywhere near data |
| **B, plum** | `#6b2d72` | 9.0 : 1 (AA) | `#2166ac`, rent "much cheaper" (ΔE 39) | No map colour is purple, so it can't be read as data |

## Option A: brick, two-weight wordmark

"Habiter" in semibold ink, "MTL" in extra-bold brick with a little letter-spacing. Quiet,
typographic; the colour does the branding.

| French, phone | English, phone | Rent map under it |
|---|---|---|
| ![A, French](A-fr-home.webp) | ![A, English](A-en-home.webp) | ![A, rent map](A-fr-rentmap.webp) |

Next to the rent map, the brick "MTL" sits close in hue to the orange-brown "pricier"
neighbourhoods. It's only the header, but the two read as related.

## Option B: plum, "MTL" as a tag

"Habiter" in bold ink, "MTL" in white caps on a small plum tag (4 px radius: half the 8 px
control radius, so it reads as a label, not a button). More of a mark: the tag reads as a badge at any size, including a future favicon
("MTL" on plum).

| French, phone | English, phone | Rent map under it |
|---|---|---|
| ![B, French](B-fr-home.webp) | ![B, English](B-en-home.webp) | ![B, rent map](B-fr-rentmap.webp) |

**Impeccable's recommendation: B.** The accent's one job is to be recognisable without being
mistaken for data, and plum is the only one of the two that no map colour can be confused with.
If you prefer the warmth of A, it works as long as the rule "never near data" holds.

## Hero map (shown in all four home screenshots)

The link-preview image (real UdeM medians, the site's commute colours) placed under the intro,
cropped to the island, 196 px tall, with a caption saying what it is:
"Trajet typique en transport collectif vers l’UdeM, un matin de semaine : vert, moins de 20 min;
rouge, plus de 90 min." / "Typical weekday-morning transit commute to UdeM: green, under 20 min;
red, over 90 min."

- It's an image, not a map control: it shows what the site does before the form, and the form
  still starts on the first phone screen (campus buttons visible).
- Its alt text says the same as the caption; it is decorative to screen readers only if the
  caption stays.
- It's UdeM only (the example search). It doesn't change with the form.
- **Needs your OK:** the M4 rule was "the map is the results view, not the homepage". A static
  picture doesn't break the spirit (no interaction, no second map UI), but it's a change to that
  decision.
- Built version: a dedicated crop exported by `og-image` (an extra 720 × 400 file), so the page
  doesn't download the 1200 × 630 preview image and crop it in CSS.

## Motion plan (not shown: screenshots can't move)

DESIGN.md today says "colour-only transitions" and "no scroll animation". This plan keeps the
second rule and amends the first, only where motion explains a change:

| Moment | What moves | How | Why |
|---|---|---|---|
| **Re-sort** (fastest ↔ cheapest), the focal moment | the cards slide to their new order | View Transitions API (`document.startViewTransition`), 220 ms ease-out; browsers without it just re-render | the comparison is the product: the eye can follow where a neighbourhood went |
| Detail panel opening | the panel's height, the chevron | CSS grid rows `0fr → 1fr`, 180 ms ease-out; chevron rotates 180° | shows where the details come from and that the card is now open |
| "Show N more" | only the newly shown cards | opacity 0 → 1, 150 ms, via `@starting-style` | the eye finds what's new; nothing else moves |
| List ↔ map switch | the view area | 150 ms crossfade (View Transitions); the map fades in once its tiles are drawn | no flash of an empty map |
| First load of results | nothing | — | Operate surface: no choreography before the answer |

- **No library:** CSS and the browser's View Transitions only; nothing added to the bundle.
- **Reduced motion:** the existing rule in `globals.css` (DR5-4) already sets every transition
  and animation to 0 s; view transitions are skipped under `prefers-reduced-motion: reduce`.
- **Budget:** transforms and opacity only (no layout animation except the panel's grid rows);
  each runs once per user action.

## What you pick

1. **A or B** (or "A with the tag", "B as two weights": the shapes and colours can be swapped).
2. **Hero map:** yes / no (it changes the M4 "no map on the homepage" decision).
3. **Motion plan:** yes / change / no.

Then M6a.2 is built on this branch with Impeccable, `/qa` at phone size, and one PR.
