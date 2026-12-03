# Habiter MTL

**Find where to live in Montréal without a car:** a bilingual web app that ranks Montréal
neighbourhoods for students by transit commute to their campus and by estimated rent, built
entirely from open data.

**Status: soft launch, December 2026, at https://habitermtl.vercel.app. Schedules are refreshed
in January 2027.**

![Map view: typical transit commute to Université de Montréal from each neighbourhood, for a 3½ up to $1,500 a month and at most 45 minutes](docs/screenshots/readme/map-commute-udem.webp)

*Map view for UdeM, a 3½ (one bedroom) up to $1,500 a month and at most 45 minutes: the
darker the green, the shorter the typical commute.*

## What it does

Pick your campus (UdeM, McGill, Concordia SGW), size (room / studio / 3½ / 4½), an optional
budget and a maximum transit commute. The site shows:

- a ranked shortlist of neighbourhoods that fit,
- a map of Montréal neighbourhoods coloured by transit commute time or rent, as a second view,
- a detail panel per neighbourhood: commute estimate, rent estimate, data source, date and reliability.

**Data honesty is rule #1.** Every number shows where it comes from, when, and how reliable it is.
When the data is too thin, the site says "not enough data" instead of guessing.
See [DATA_SOURCES.md](DATA_SOURCES.md) and [docs/methodology.md](docs/methodology.md).

## How it's built

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/pipeline-dark.svg">
  <img src="docs/diagrams/pipeline-light.svg" width="900" alt="How Habiter MTL is built. Open data (Statistics Canada census areas giving about 3,200 home points, OpenStreetMap streets, and the STM, REM and exo schedules) goes into R5 routing, which leaves every minute from 7:30 to 8:30 to each campus; with the Montréal neighbourhood boundaries, the median per neighbourhood is published as commute.json. CMHC average rents by area and Statistics Canada's citywide asking rent become rent estimates, published as rent.json. Both files feed the Next.js site on Vercel, in French and English. Below, the validation loop, out of sample: Google Maps trips looked up by hand and committed before any R5 run; validate R5 against them with every setting frozen (pass within 5 minutes or 15%); explain each failure, and fix data errors from an independent source, never from Google's times; then a new batch, every result published as computed; and the loop repeats.">
</picture>

The lower half is how the commute times are checked; the details are below.

## Tech

- **Routing pipeline (Python 3.12):** [r5py](https://r5py.readthedocs.io/) on Conveyal's R5
  engine routes about 3,200 residential sample points (one per census dissemination area,
  weighted by occupied dwellings) to each campus building, over OpenStreetMap streets and the
  STM, REM and exo GTFS schedules. It departs every minute from 7:30 to 8:30 and keeps the
  median per neighbourhood, so waiting for the bus counts. geopandas handles the geography.
- **Rent estimates:** CMHC Rental Market Survey ratios per area, scaled to Statistics Canada's
  citywide asking rent, through a hand-built crosswalk from the city's neighbourhoods to CMHC's
  areas that is checked against CMHC's unit counts.
- **Website:** Next.js 16 (App Router, pages prerendered), React 19, TypeScript, Tailwind CSS 4
  and MapLibre GL. French at `/`, English at `/en`. Page shells are prerendered and the results
  are rendered on the server from precomputed JSON: no database, routing server or accounts.
- **Tests and CI:** pytest (including tests that start the JVM, run locally), Vitest and ruff.
  GitHub Actions runs lint, tests and the production build on every pull request. When the
  export became bilingual, a fingerprint test proved that no published number changed.

## How the commute times were validated

R5's times were compared with Google Maps on hand-picked trips (Tuesday 2026-12-01, arrive
by 8:30). A trip passes if R5's median is within 5 minutes or 15% of Google's, whichever is
larger.

- **UdeM: 6 of 7 transit trips pass** (plus the two platform walks the building-access
  adjustments were calibrated on). The walking speed (4.0 km/h) and those adjustments were
  tuned on these same routes, so this is an in-sample result. The one failure is Google's
  choice of a slower first trip; against the like-for-like trip it passes.
- **McGill: 4 of 5, Concordia: 5 of 5 transit trips**, with the walking speed frozen. The mean
  difference is +0.4 min for both. The McGill failure (+7 min on a REM trip) is explained in
  the report, not tuned away.
- **Out of sample (M6a):** new routes, their Google times committed before any R5 run, checked
  with every setting frozen and published as computed.
  - **Batch 1: 2 of 4 pass.** In one failure, Google's first suggestion is slower than the
    fastest trip Google lists itself. In the other, one REM platform's position (Des Sources,
    downtown-bound) in the REM's schedule data differs by about 100 m from its OpenStreetMap
    position, which connected it to a dead-end road in our walking network and added 12 min of
    walking. We now use the OpenStreetMap position. That made Pointe-Claire, Dorval and Dollard-Des Ormeaux up to
    4 min faster and changed nothing else.
  - **Batch 2, chosen and committed before the corrected run: 4 of 4 pass**, two near the limit.

Full method and results: [pipeline/validation/VALIDATION.md](pipeline/validation/VALIDATION.md).

## Licence

The **code** is under the [MIT licence](LICENSE).

The **data** keeps its own licences: the MIT licence does not cover it. That includes the
files the pipeline publishes in `web/public/data/` and the committed tables in
`pipeline/crosswalk/` and `pipeline/validation/`, which are derived from:

| Data | Publisher | Licence |
|---|---|---|
| Neighbourhood boundaries and dwelling counts | Ville de Montréal | CC BY 4.0 |
| Bus and metro schedules (GTFS) | STM | CC BY 4.0, plus the STM's condition that metro schedules are indicative and may not be used for a metro timetable app ([how we comply](DATA_SOURCES.md#stm-metro-schedule-condition-how-we-comply)) |
| REM schedules (GTFS) | Réseau express métropolitain | CC BY 4.0 |
| Commuter train schedules (GTFS) | exo | CC BY 4.0 |
| Street network | © OpenStreetMap contributors (Geofabrik extract) | ODbL 1.0 |
| Census geography; citywide asking rent | Statistics Canada | Statistics Canada Open Licence |
| Average rents and rental units by area | CMHC | CMHC Licence Agreement for the Use of Data |
| Trip times used to check the routing (`pipeline/validation/`) | Google Maps, looked up by hand | Google Maps Terms of Service (not open data); only trip durations and lines are recorded |

The site's basemap is served by OpenFreeMap (© OpenMapTiles, data © OpenStreetMap
contributors), and its font is Public Sans (SIL Open Font License 1.1). The data sources'
versions, links and exact credits are in [DATA_SOURCES.md](DATA_SOURCES.md).

---

# Developer docs

## How it works

```
open data (manual downloads)          offline Python pipeline              static website
data/raw/  ───────────────────────►   pipeline/  (r5py, geopandas)  ──►   web/public/data/*.json
                                                                          web/  (Next.js + MapLibre)
```

Everything is precomputed. There is no routing server, database or account system in production.

## Repository layout

| Path | What |
|---|---|
| `data/` | Downloaded and intermediate data (gitignored) + `manifest.csv` (committed). See [data/README.md](data/README.md). |
| `pipeline/` | Python pipeline: boundaries, sample points, travel times, rent estimates, export. |
| `web/` | Next.js site (from Phase 1.5). Reads static JSON from `web/public/data/`. |
| `docs/` | Methodology and limitations. |

## Run

### Pipeline (Windows)

Prerequisite: [Miniforge](https://github.com/conda-forge/miniforge) (provides `mamba`/`conda`).
The environment brings its own Python 3.12 and OpenJDK 21, so it does not touch your system Java or Python.

Open **Miniforge Prompt** in the repo folder:

```bat
mamba env create -f pipeline\environment.yml
mamba activate mtlhousing
pip install -e pipeline --no-deps
pytest pipeline
```

To update the environment after `environment.yml` changes:

```bat
mamba env update -f pipeline\environment.yml --prune
```

Pipeline steps (run in order, from the repo root, inside the env). Each step caches its output in `data/interim/` and is safe to re-run:

```bat
python -m mtlhousing boundaries      :: quartiers -> data/interim/quartiers.parquet
python -m mtlhousing sample-points   :: StatCan DAs -> residential sample points (first run ~10 s)
python -m mtlhousing osm-clip        :: Québec PBF -> Montréal PBF (~45 s, skipped if unchanged)
python -m mtlhousing gtfs-check      :: feed periods + validates the analysis date in pipeline/analysis.json (exit 1 if not OK)
python -m mtlhousing tunnel-check    :: walk-only check: UdeM metro -> Roger-Gaudry through the tunnel
python -m mtlhousing travel-times --campus udem   :: r5py, ~25 min; JVM capped at 6 GB
python -m mtlhousing travel-times --campus udem --repair-only   :: re-route only homes that reached nothing
python -m mtlhousing aggregate --campus udem      :: per-quartier median/p10/p90, access adjustments, flags
python -m mtlhousing export                       :: web/public/data/*.json(geojson) for every campus with results + check maps
python -m mtlhousing validate --campus udem       :: R5 vs Google routes -> pipeline/validation/udem_results.csv
python -m mtlhousing access-check --campus udem   :: R5 platform -> building walks and the access adjustments they imply
python -m mtlhousing crosswalk-check  :: quartier -> CMHC neighbourhood -> zone, checked against CMHC unit counts (exit 1 on a problem)
python -m mtlhousing rent             :: rent estimate per quartier and bedroom type -> data/interim/rent_by_quartier.csv
python -m mtlhousing rent-export      :: re-checks the crosswalk, rounds to $25 -> web/public/data/rent.json (committed)
python -m mtlhousing vacant-check     :: after `rent`: CMHC asking (vacant-unit) rent ratios vs all-unit ratios per island zone -> web/public/data/vacant_check.json (committed; changes no estimate)
python -m mtlhousing og-image         :: link-preview map (UdeM commute colours) -> web/app/(fr)/ and (en)/en/opengraph-image.png; the commute ripple's picture and data -> web/public/images/commute-udem-hero.png, web/public/data/hero.json
python -m mtlhousing validate-out-of-sample --batch 2   :: a committed out-of-sample batch -> its results file, written once
python -m mtlhousing validate-out-of-sample --batch 1 --route O3 --out data\interim\o3.csv   :: one route, reference only
```

Refreshing the schedules (M5.5). The weekly `GTFS feeds` workflow opens an Issue when a feed
has a new file or ends within 30 days. Then, at home with other apps closed:

```bat
python -m mtlhousing refresh-feeds --check   :: what changed; downloads nothing into data/raw
python -m mtlhousing refresh-feeds           :: download + check all three; archive the old ones (data/raw/gtfs/archive/) and update data/manifest.csv
python -m mtlhousing refresh --date 2027-01-13   :: example date: checks it in every feed, writes pipeline/analysis.json, routes all campuses, export, og-image, validate (reference) + change report
```

`refresh` runs `refresh-feeds` first; with `--no-download` it uses the feeds already in
`data/raw/gtfs`, which must match `data/manifest.csv`. Routing takes about 50 minutes for
the three campuses with other apps closed (M5.5 proof run, 2026-11-26: UdeM 1,222 s, McGill
894 s, Concordia 904 s). The change report goes to
`data/interim/refresh/report-<date>.md`; paste it in the PR. Any failing step stops the run,
except validate (a reference, run last). `export` refuses campuses routed on different dates or
feeds, so a run that stopped partway can't be published by accident.

### Web

Requires Node 22.12+ (Vitest 5; CI uses Node 22). From the repo root:

```bat
cd web
npm ci
npm run dev        :: http://localhost:3000
npm test           :: Vitest: rent classes, commute texts, search parsing, UI strings (web/lib/**/*.test.ts)
```

Pages, in French (the default) and English (M5.3b, owner's M5 decision 7). Each language has
its own paths, listed in `web/lib/routes.ts`; the header's "English" / "Français" link opens the
same page in the other language, keeping the search. There is no automatic redirect.

| Page | French | English |
|---|---|---|
| Search | `/` | `/en` |
| Results | `/resultats` | `/en/results` |
| How it works | `/comment-ca-marche` | `/en/how-it-works` |
| Sources and limitations | `/sources` | `/en/sources` |
| How to check a listing | `/verifier-une-annonce` | `/en/check-a-listing` |

The shared page code is in `web/app/_site/`; `web/app/(fr)` and `web/app/(en)` are the two root
layouts and their thin route files. All UI text is in `web/lib/strings/` (`en.ts`, `fr.ts`, same
shape, Québec formats in French); the design system is described in `web/DESIGN.md`.

- Search: the search form first (campus, size, optional budget, max commute; picking "Room"
  shows the Greater Montréal room rent before the budget), then the commute ripple (choose a
  campus and the island lights up by median commute; a max-commute slider with a live count,
  the same setting as the form's) and an example search.
- Results: the shortlist. Every neighbourhood within the max commute, grouped by budget
  (within budget / above budget / too little data to compare; rent never hides one), fastest
  commute or cheapest rent first; each card opens a detail panel (commute range, buildings,
  rent basis, sources). For UdeM, the times can be to one building (`building=`) instead of
  the fastest one per home. Rules: `web/lib/shortlist.ts`.
  - `view=map`: the same results on a map (commute or rent colours; what's over the max
    commute is greyed with the reason in its popup). The list stays the default. Basemap: OpenFreeMap (no API key).
  - `open=<id>`: opens that card (the map popup's "Show details").
  - "Copy link" copies the clean link of the search (no empty `budget=`, no `open=`; `building`,
    `view` and `sort` kept), and the address bar shows the same. Link previews are text only: the
    search's own title and description.
- How it works: where the commute times and rents come from, and the shortlist rules.
- Sources and limitations: The known limitations, how the commute times were
  checked against Google Maps, the commute and rent limits, the check of the rents against
  CMHC's asking rents by zone (`vacant_check.json`), every source with its link, licence
  and date, the credits, and an About block. Its typed facts (`web/lib/sources.ts`) are tested
  against `pipeline/validation/`, `DATA_SOURCES.md` and `data/manifest.csv`.
- How to check a listing: checking the trip from the exact address, what the rent includes,
  visiting before paying, the previous rent. Each point links the official page it comes from
  (STM, Tribunal administratif du logement, SPVM; `web/lib/listingCheck.ts`). The results link
  to it in one line under the list.
- Footer on the site's pages: the data line (schedule day, CMHC period, StatCan quarter) and
  links to How it works, Sources and How to check a listing.

They read `web/public/data/neighbourhoods.geojson`, `commute.json` and `rent.json` (written by
the pipeline's `export` and `rent-export` steps and committed), and the ripple reads
`hero.json` (simplified outlines and medians, written by `og-image` from those files). Text the site shows from these
files (campus and building names, credits, CMHC's grade words, the crosswalk notes) is written
in both languages as `{"en": ..., "fr": ...}` (M5.3a); `pipeline/tests/test_bilingual_export.py`
checks the bilingual re-export changed no number.

## Status

See [docs/ROADMAP.md](docs/ROADMAP.md).

## Credits

Data sources and required attributions are listed in [DATA_SOURCES.md](DATA_SOURCES.md).
