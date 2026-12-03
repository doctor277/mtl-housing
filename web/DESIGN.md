# Design

The design system in use. Two sources, with fixed roles (CLAUDE.md, "Plugins"):

1. **UI UX Pro Max generated the base system once** (M4.1, 2026-11-23):
   [`design/MASTER.md`](design/MASTER.md), [`design/tokens.css`](design/tokens.css),
   [`design/tokens.json`](design/tokens.json), [`design/preview.html`](design/preview.html).
   Query: "housing search tool students transit mobile", dials variance 4, motion 3,
   density 5. Those files are kept exactly as generated and are not regenerated.
2. **Impeccable critiques it and wins any conflict.** Its overrides are below. Where this
   file and `MASTER.md` disagree, this file is what the code does.

The tokens themselves live in [`app/globals.css`](app/globals.css) (`@theme`).

## Scene

A student filling in a short search on a phone, on campus or on the bus, by day or in the
evening; then reading a shortlist. Light only: daytime use, and the map's data colours
(rent and commute classes) were validated on a light basemap. No dark mode.

## Kept from MASTER.md

- **Palette roles:** background `#f8fafc` (paper), card `#ffffff` (surface), foreground
  `#0f172a` (ink), muted foreground `#475569`, ring `#2563eb`.
- **Body face:** Public Sans (self-hosted by `next/font`).
- **Spacing scale:** 4 / 8 / 16 / 24 / 32 / 48 / 64 px (Tailwind's 1, 2, 4, 6, 8, 12, 16).
- **Control radius:** 8 px. **Touch targets:** at least 44 px (choices and buttons are 48).
- **Style:** flat, no gradients; visible focus; 150–200 ms colour transitions; no emoji as
  icons; no colour-only meaning.

## Overridden by Impeccable, and why

| MASTER.md says | Used instead | Why |
|---|---|---|
| Heading font Lexend Mega ("bold, neubrutalist, loud, quirky") | Public Sans for everything | An app people operate needs one calm workhorse family; a very wide display face fights long French words (M5) and contradicts MASTER's own "flat, minimal" style. |
| Accent / CTA orange `#EA580C` with black text | Primary action in ink `#0f172a`, white text | Orange already means "pricier than average" on the rent map. Colour is kept for data: the UI is ink on paper, blue only for links and focus. |
| Primary blue `#2563EB` for buttons | Blue only for focus ring (`#2563eb`) and links (`#1d4ed8`, 6.4:1) | Same reason: the rent map's "cheaper" classes are blue. |
| Border `#E4ECFC` on inputs | Control edges `#64748b` (4.6:1 on paper); `#e2e8f0` only for dividers | WCAG 1.4.11: a control's edge needs 3:1. MASTER's border is 1.2:1. |
| Destructive `#DC2626` | Error text `#b91c1c` (6.2:1) | More margin above AA for small error text. |
| Input focus: `outline: none` + 20% box-shadow | 2 px solid outline, 2 px offset, `#2563eb` | A faint glow is not a visible focus indicator. |
| Shadows sm–xl; cards with shadow, hover lift (`translateY`), `transition: all` | No shadows; borders and spacing separate things; colour-only transitions | MASTER's own style is flat; lifts and `transition: all` are motion without meaning. |
| Page pattern "Product demo + features" (hero video, feature sections) | The first screen is the tool: one line, then the search | Owner's first-screen spec; this is an app, not a landing page. |
| GSAP scroll reveal | No scroll animation, no GSAP | Content is visible by default; an extra library for decoration isn't justified. |
| Modal spec (blur backdrop) | No modals | Nothing here needs to interrupt. |

## Components so far (M4.1, M4.2)

- **Choice:** a fieldset of native radio buttons drawn as 48 px buttons in a grid; unselected
  = white with control edge, selected = ink fill, white semibold text; pressed = the hover
  colour (touch has no hover). On the first screen nothing is preselected: every choice is
  the user's (the commute ripple fills in campus and max commute only once the user touches it;
  see "Identity", M6a.2, owner). "Change search" on the results starts from the current search. Works with
  keyboard (arrow keys) and screen readers; the first screen's form submits without
  JavaScript (see "JavaScript" below).
- **Budget field:** labelled number input with a `$` prefix, any whole dollar (owner, M4.3).
- **Map popups (M4.3):** drawn in the system, not MapLibre's defaults: Public Sans 14 px,
  ink on white, 1 px control edge, 8 px radius, no shadow, a drawn close icon with a 44 px
  target. Campus pins are ink. The results map's legend sits below the map, never over it.
- **Primary button:** ink, 48 px, full width on phones, content width from `sm`.
- **Text links:** `#1d4ed8`, underlined, semibold; standalone ones have a 44 px hit area.
- **Shortlist card:** a native `<details>` in a white card with a control edge. Summary: name
  and borough on the left; minutes (semibold) and rent, tabular, on a shared right edge; a
  caveat badge, if any, on its own line. Opening it shows the detail panel in place (no modal).
- **Reliability badge:** words, never colour, and only for real caveats: "Wider-area
  estimate" has a solid outline; "Low reliability" and "Not enough data" a dashed one. The
  normal case is said once above the list ("All rents are estimates.", ROADMAP decision 16).
- **Sort toggle:** two links styled like Choice buttons (ink = current, `aria-current`).
  View, sort and the map's colour toggle all put their label on its own line above the
  buttons, so longer French labels never split a group and the buttons line up (Impeccable,
  M5.3b). View and sort stack on phones and sit side by side from `sm`; "Change search" and
  "Copy link" share one row (design review DR5-1, owner, M5.3b), so the first card stays in
  the first phone viewport. Don't add controls or space above the first card.
  One owner exception (M6c.2): UdeM results put the building choice (Either building,
  Roger-Gaudry, Jean-Brillant; not "Fastest", which the sort uses, owner #27) above the view toggle, as one row of three equal links whose labels wrap
  inside the button, like the form's choices. "Change search" shows the same choice only
  while UdeM is picked (CSS `:has`, like the room note); the first screen never does.
- **Budget groups (M6c.2, owner):** "Estimated within your budget", "Estimated above your
  budget", "Too little data to compare" (owner, #27: the headings say "Estimated"). Rent never
  hides a neighbourhood or greys it on the map; its popup says "Estimated above budget". Only
  the max commute (and missing commute data) greys one. Cards under "Too little data to
  compare" drop the "Not enough data" badge, which would repeat the heading; other badges stay.
- **Reduced motion:** under `prefers-reduced-motion: reduce`, no transitions or animations
  (DR5-4).
- **Short hints:** items joined with " · ", each kept on one line (non-breaking spaces), so
  a line breaks only between items (the size hint, DR5-5).
- **Language switch (M5.3b):** one plain text link at the right of the header, naming the
  other language in that language ("English" / "Français"), `lang` and `hreflang` set, 44 px.
  Not a flag, pill or toggle control (Impeccable).
- **Budget field:** the `$` sits where the language puts it: before the number in English,
  after it in French ("1 500 $").
- **404 page (M5.3b):** stands alone (two root layouts, no shared frame): French first, a
  divider, English below, each linking to its own search.
- **Map labels:** French pages show the basemap's French place names (`name:fr`, else the
  local name); English pages keep the style's own labels.
- **Show more:** a `<details>` per group after the first 5 cards; its control stays in place and
  reads "Show fewer" when open.
- **Browser surfaces:** themed selection, caret, accent colour and focus ring; no browser tap
  tint. Tabular numerals only where numbers line up in columns (minutes and rents on cards).

## Identity (M6a.2, owner)

Chosen from two options (`docs/design-options/m6a-2/OPTIONS.md`): option B.

- **Brand colour:** plum `#6b2d72` (`--color-brand`), 9.0:1 on paper, white on it 9.4:1. It is
  used in exactly three places: the wordmark's tag, a 3 px rule along the top of the header, and
  the campus pin on the commute ripple (owner). It is never a data colour (no map class is
  purple), and never on cards, buttons, links or focus, which keep ink, blue and focus blue.
- **Wordmark:** "Habiter" in bold ink, then "MTL" in white caps on a plum tag (4 px radius,
  half the control radius, so it reads as a label, not a button). The same in both languages;
  the link's accessible name is "Habiter MTL".
- **Commute ripple (the first screen's signature moment):** right below the search form (the
  form comes first, under the intro, so a phone shows it on first load: M6c.1, owner), three
  campus buttons, the island (9:4, shorter than M6a.2's 9:5), then the max-commute slider, the
  live count in semibold ("46 quartiers à 45 min ou moins de l’UdeM"), a swatch key of only
  the colours on screen plus the greys, a one-line data note and the credit line.
  - The island is always drawn: one neutral grey (`--color-line`) for anything not lit (not
    reached yet, or over the max), white edges. Colour means "reached, and within the max"
    (Impeccable). Neighbourhoods with residents but no commute data are the maps' no-data
    grey from the start, with their own key entry: "over the max" and "no commute data" are
    never one swatch (M6c.1). The results map splits its grey the same way. The park nobody
    lives in (Parc Jean-Drapeau) looks as on the results map, light grey with a dashed dark
    outline, keyed "No residents (park)" (owner, #26).
  - Choosing a campus lights the island up neighbourhood by neighbourhood in order of their
    median commute, in their true colours, over 1.8 s (ease-out) out to the highest median,
    with a small "≤ N min" clock while it fills; then what is over the max fades to grey over
    300 ms (owner) and the slider's filter takes over.
  - The slider snaps to the form's values (20 / 30 / 45 / 60) and is the same setting as the
    form's max commute; the campus buttons are the form's campus. Both ways, but the form
    stays unselected on load (M4's "nothing preselected", owner): it takes the hero's campus
    and max only once the user taps a campus or moves the slider. The hero follows the form's
    changes at any time. Without JavaScript the hero's controls are disabled.
  - One plum pin per campus, its first building, in the live map and the static picture alike.
  - It is a picture of the data, not a map control: no pan, zoom or popups; the results map
    stays the place to explore (M4).
  - First paint is the static picture: the same island, UdeM, drawn by the pipeline's og-image
    step already settled at the starting max (45 min, the example search's), so it equals the
    live map's end state. MapLibre and `hero.json` load in the background. While they load, a
    choice the picture doesn't show (another campus or max) shows "loading" instead.
  - If they fail, take over 8 s, or data saver is on, the static picture stays with its count
    and key (UdeM, 45 min). Nothing moves (owner): "Map unavailable, use the form above." takes
    the campus buttons' place at their height (their "Show commutes to" label stays), and the
    slider stays, disabled at 45 min, since the picture can't follow it. The form above still
    has every choice.
  - No basemap: the island's own outlines on the page colour. Measured at phone size: 61 fps,
    and 53–60 fps with the CPU slowed 4× (owner's bar: 30).
  - Reduced motion: no ripple; the final state at once.

**JavaScript.** The first screen's form submits without it. The results page needs it: the
results stream in after the page loads, so without JavaScript the page shows only a
`<noscript>` line saying so (M5.1). Earlier notes here and in the M4 PRs said the results
worked without JavaScript; that was wrong.

The results' map view (M4.3) is drawn in this system. The older explorer at `/map` was deleted
in M5.1 (owner, M5 decision 3).
