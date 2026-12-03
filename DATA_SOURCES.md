# Data sources

All inputs used to compute the site's numbers are free and open; Google Maps (row 11) is used only to check them. **No listing sites are scraped.**
Raw files live in `data/raw/` (gitignored). Their exact versions are pinned in [`data/manifest.csv`](data/manifest.csv) (download date + SHA-256).

| # | Dataset | Publisher | Used for | Phase | Licence | Status |
|---|---|---|---|---|---|---|
| 1 | Quartiers de référence en habitation (GeoJSON) | Ville de Montréal, [donnees.montreal.ca/dataset/quartiers](https://donnees.montreal.ca/dataset/quartiers) | Neighbourhood polygons (91 quartiers, includes the villes liées) | 1 | CC BY 4.0 | downloaded |
| 2 | Nombre de logements par quartier de référence (CSV) | Ville de Montréal, same page | Dwelling counts per quartier (cross-check) | 1 | CC BY 4.0 | downloaded |
| 3 | STM GTFS *planifiés* | Société de transport de Montréal, [données ouvertes](https://www.stm.info/a-propos/documents-donnees/donnees-ouvertes) | Bus + metro schedules | 1 | CC BY 4.0 + metro condition (below) | downloaded |
| 4 | REM GTFS | Réseau express métropolitain ([rem.info](https://rem.info/en), [French](https://rem.info/fr)). The REM has no open-data page and publishes its schedules only as this file: [gtfs.gpmmom.ca](https://gtfs.gpmmom.ca/gtfs/gtfs.zip) (GTFS zip; licence in `__Licence.txt` inside) | REM light metro schedules | 1 | CC BY 4.0 | downloaded |
| 5 | exo GTFS, trains | exo, [données ouvertes](https://exo.quebec/fr/a-propos/donnees-ouvertes) | Commuter rail (5 lines) | 1 | CC BY 4.0 | downloaded |
| 6 | OpenStreetMap, Québec extract (`.osm.pbf`) | Geofabrik, download.geofabrik.de | Walking network for r5py | 1 | ODbL 1.0 | downloaded |
| 7 | 2021 Census Geographic Attribute File (92-151-X) | Statistics Canada | Dissemination-area representative points + occupied-dwelling counts → residential sample points; each DA's census tract (crosswalk check) | 1, 2 | Statistics Canada Open Licence | downloaded |
| 8 | Rental Market Survey, average rent by bedroom type, October 2025, Row / Apartment, Montréal CMA, **Neighbourhood** level (110) + **Zone** level (39, fallback) | CMHC [Housing Market Information Portal](https://www03.cmhc-schl.gc.ca/hmip-pimh/en) (CSV export) | Relative rent level per area (ratio to the CMA average) | 2 | CMHC Licence Agreement for the Use of Data | downloaded |
| 9 | Table 46-10-0092-01, Asking rent and paid rent prices, by rental unit type and number of bedrooms (experimental estimates), quarterly | Statistics Canada, [table page](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=4610009201) | Citywide asking rent, Montréal CMA | 2 | Statistics Canada Open Licence | downloaded |
| 10 | Rental Market Survey, rental universe (number of units) by bedroom type, October 2025, Row / Apartment, Montréal CMA, by **Zone**, **Neighbourhood** and **Census Tract** (Primary Rental Market, table 2.2.11) | CMHC [Housing Market Information Portal](https://www03.cmhc-schl.gc.ca/hmip-pimh/en) (CSV export) | Checking the crosswalk quartier → CMHC neighbourhood → zone; splitting quartiers between neighbourhoods by rental units. Shown on the site only in the crosswalk notes on `/sources` (shares and counts of rental units) | 2 | CMHC Licence Agreement for the Use of Data | downloaded |
| 11 | Google Maps transit directions, looked up by hand ("Arrive by 8:30", first suggested trip and fastest trip listed) | Google | Validation only: checking R5's trip times (`pipeline/validation/`). Never used to compute a number on the site. Dates: UdeM 2026-11-20, McGill and Concordia 2026-11-23 (for Tue 2026-12-01); out-of-sample batches 2026-11-30 (for Tue 2026-12-08) | 1, 3, M6a | Not open data: Google Maps Terms of Service. Only the trip durations and lines are recorded | looked up |
| 12 | Rental Market Survey Data Tables 2025, Montréal (Excel, published 2025-12-11): table **3.1.9**, average rents of **vacant** and occupied units by **Zone** and bedroom type, October 2025, Row / Apartment; and table **3.1.2**, average rents by zone (the same values as row 8's zone export); the CMA vacancy rate from table 3.1.1 is quoted in `docs/methodology.md` | CMHC, [Rental Market Survey Data Tables](https://www.cmhc-schl.gc.ca/professionals/housing-markets-data-and-research/housing-data/data-tables/rental-market/rental-market-report-data-tables) (Edition 2025, Geography Montreal); [French](https://www.cmhc-schl.gc.ca/professionnels/marche-du-logement-donnees-et-recherche/donnees-sur-le-logement/tableaux-de-donnees/donnees-sur-le-marche-locatif/tableaux-de-donnees-tires-de-lenquete-sur-les-logements-locatifs) | Checking our rent pattern against asking rents: each zone's vacant-unit rent ratio to the CMA vs its all-unit ratio (M6c.3, `/sources`). Never changes an estimate | M6c | CMHC Licence Agreement for the Use of Data | downloaded |

## Licences

The site's sources page links each licence to these pages, the French page from the French site
(checked 2026-11-25; the test `web/lib/sources.test.ts` checks the site uses these names and
links in both languages):

| Licence | Link | French page | French name | Note |
|---|---|---|---|---|
| CC BY 4.0 | https://creativecommons.org/licenses/by/4.0/ | https://creativecommons.org/licenses/by/4.0/deed.fr | CC BY 4.0 | |
| ODbL 1.0 | https://www.openstreetmap.org/copyright | https://www.openstreetmap.org/copyright/fr | ODbL 1.0 | OpenStreetMap's own licence page, as OSM asks |
| Statistics Canada Open Licence | https://www.statcan.gc.ca/en/reference/licence | https://www.statcan.gc.ca/fr/reference/licence | Licence ouverte de Statistique Canada | |
| CMHC Licence Agreement for the Use of Data | https://www.cmhc-schl.gc.ca/professionals/housing-markets-data-and-research/housing-data/cmhc-licence-agreement-use-of-data | https://www.cmhc-schl.gc.ca/professionnels/marche-du-logement-donnees-et-recherche/donnees-sur-le-logement/entente-de-licence-avec-la-schl-pour-lutilisation-de-donnees | Entente de licence avec la SCHL pour l’utilisation de données | The HMIP export is governed by it |

French pages of the sources, linked from the French site (M5.3b): StatCan table
https://www150.statcan.gc.ca/t1/tbl1/fr/tv.action?pid=4610009201, census attribute file
https://www12.statcan.gc.ca/census-recensement/2021/geo/aip-pia/attribute-attribs/index2021-fra.cfm,
CMHC's portal https://www03.cmhc-schl.gc.ca/hmip-pimh/fr. The STM, exo and Ville de Montréal pages
are French already; Geofabrik has no French page; the REM link is its file.

## Attribution text to show on the site

- **OpenStreetMap:** "© OpenStreetMap contributors" (ODbL). Must appear on the map and on the sources page.
- **Ville de Montréal:** "With data from Quartiers de référence en habitation taken from the Ville de Montréal open data website, licensed under CC BY 4.0." (the city's suggested credit for digital products, translated: the city publishes it in French only; owner, M5.3a).
- **Statistics Canada:** "Adapted from Statistics Canada, [product], [date]. This does not constitute an endorsement by Statistics Canada of this product."
- **CMHC:** "Adapted from Canada Mortgage and Housing Corporation, [product], [date]. This does not constitute an endorsement by Canada Mortgage and Housing Corporation of this product." (the licence's notice, word for word; [licence agreement](https://www.cmhc-schl.gc.ca/professionals/housing-markets-data-and-research/housing-data/cmhc-licence-agreement-use-of-data)). **No CMHC logo.**
- **STM, REM, exo (CC BY 4.0):** "Transit schedules: Société de transport de Montréal, Réseau express métropolitain and exo, licensed under CC BY 4.0. Travel times are derived from these schedules." Name each publisher, link the licence, and say the data was transformed.

**In French** (M5.3a, owner's M5 decision 6: each from the publisher's own French page). The
pipeline writes both languages into the data files (`export.py`, `rent_export.py`):
- **OpenStreetMap:** "© les contributeurs d’OpenStreetMap (ODbL)" (owner, M5.3a; OSM's French
  pages give no fixed French credit line).
- **Ville de Montréal:** "Avec les données Quartiers de référence en habitation tirées du site
  web des données ouvertes de la Ville de Montréal, sous licence CC BY 4.0.", the city's
  suggested credit for digital products ([licence page](https://donnees.montreal.ca/licence-d-utilisation)).
- **Statistics Canada:** "Adapté de Statistique Canada, [produit], [date]. Cela ne constitue pas
  une approbation de ce produit par Statistique Canada." ([licence, French](https://www.statcan.gc.ca/fr/reference/licence)).
  Table title as StatCan writes it in French ("Prix des loyers demandés et des loyers payés,
  selon le type d’unité locative et le nombre de chambres, estimations expérimentales") and its
  quarter ("deuxième trimestre de 2026"). Census product: "Fichier des attributs géographiques"
  (StatCan's French catalogue, [92-151-G](https://www150.statcan.gc.ca/n1/fr/catalogue/92-151-G)),
  "Recensement de 2021".
- **CMHC:** "Adaptation de données de la Société canadienne d’hypothèques et de logement,
  [produit], [date]. La présente ne constitue en aucun cas un appui de la Société canadienne
  d’hypothèques et de logement envers ce produit." ([licence agreement, French](https://www.cmhc-schl.gc.ca/professionnels/marche-du-logement-donnees-et-recherche/donnees-sur-le-logement/entente-de-licence-avec-la-schl-pour-lutilisation-de-donnees)).
  Survey: "Enquête sur les logements locatifs". Grade words from CMHC's French legend
  ("A – Excellent, B – Très bon, C – Bon, D – Passable (utiliser avec prudence)",
  [RMS methodology, French](https://www03.cmhc-schl.gc.ca/hmip-pimh/fr/TableMapChart/RmsMethodology)).
- **STM, REM, exo:** "Horaires du transport collectif : Société de transport de Montréal, Réseau
  express métropolitain et exo, sous licence CC BY 4.0. Les temps de trajet sont calculés à
  partir de ces horaires." (our sentence, translated).

## STM metro schedule condition: how we comply

The STM licence states that its **metro schedules are indicative**. They are meant for estimating trip durations and **may not be used to build a metro timetable application**.

This project only computes **door-to-door trip durations** (median and range per neighbourhood), which is the use the STM intends. The site never shows metro departure times, timetables or "next train" information, and the published JSON contains no schedule data, only aggregated minutes. Any future feature that would display metro times must be checked against this condition first.

## Known limits of the sources

- Feeds currently pinned (see `data/manifest.csv`):
  - STM `20261029135439_26N`, valid 2026-08-24 → 2027-01-03.
  - REM `20260520`, valid 2026-05-19 → 2026-12-31.
  - exo trains, valid 2026-10-19 → 2027-01-03.

  The analysis date must be a weekday inside **all three** windows and before the STM change on 2027-01-05. Tue 2026-11-24 / Wed 2026-11-25 / Tue 2026-12-01 / Wed 2026-12-02 all have full weekday service in every feed.
- Refreshing (M5.5): `python -m mtlhousing refresh-feeds` downloads the three feeds from fixed addresses (`config.GTFS_URLS`) and records each new file in `data/manifest.csv`. The STM's is `https://www.stm.info/sites/default/files/gtfs/gtfs_stm.zip`. On 2026-11-25 it served the same file as the current link on the open-data page (same SHA-256 as the pinned `26N`); the page also lists the previous schedule (`26S`, 2026-06-15 → 2026-10-25), which is not used. REM and exo use the addresses already in the manifest. On 2026-11-25 exo had published a newer trains file (service from 2026-11-19 to 2027-01-03) than the pinned one; the published numbers still use the pinned file until the next refresh.
- One REM stop is corrected before routing (M6a): Des Sources platform 2 (`STA_ZCD_BT_QUAI_02_DSO`) is moved from its REM GTFS position to its OpenStreetMap position (node 13325791812, stop of route relation 19668926). Its GTFS position differs from its OpenStreetMap position by about 100 m. See `pipeline/gtfs_corrections/stop_corrections.csv` and `docs/methodology.md`.
- CMHC average rents include sitting tenants and so understate what a newcomer pays. They cover purpose-built rental row houses and apartments (privately initiated structures with at least 3 rental units), not condos rented out by their owners, and not rooms. The HMIP exports carry names only, no area codes, and no link between neighbourhoods, zones and census tracts. That link is the hand-made crosswalk in `pipeline/crosswalk/`, checked against CMHC's unit counts (source 10). See `docs/methodology.md` (Phase 2) for how rents are adjusted and labelled and how the crosswalk is checked.
- Schedules are not reliability: GTFS does not capture delays, outages or detours.
