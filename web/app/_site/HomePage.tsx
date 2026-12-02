// First screen (M4): one line saying what the site does, then the search. No sign-up. In each
// language (M5.3b): French at /, English at /en.
import Image from "next/image";
import Link from "next/link";
import heroMap from "@/public/images/commute-udem-hero.png";
import { campusOptions, departureWindow, rippleMedians, rippleNoData } from "@/lib/commute";
import { countNoResidents, loadCommute, loadHoods, loadRent } from "@/lib/data";
import type { Lang } from "@/lib/localized";
import { PATHS } from "@/lib/routes";
import { EXAMPLE_SEARCH, MAX_COMMUTE_MIN, searchQuery } from "@/lib/search";
import { getStrings } from "@/lib/strings";
import CommuteRipple, { type RippleCampus } from "./CommuteRipple";
import SearchForm from "./SearchForm";

/** The campus the static picture shows (pipeline/src/mtlhousing/og_image.py CAMPUS). */
export const HERO_CAMPUS = "udem";
const FORM_ID = "search";

export default async function HomePage({ lang }: { lang: Lang }) {
  const s = getStrings(lang);
  const [commute, rent, hoods, noResidents] = await Promise.all([
    loadCommute(),
    loadRent(),
    loadHoods(),
    countNoResidents(),
  ]);
  const residentIds = hoods.map((h) => h.id);
  const campuses = campusOptions(commute, s);
  // The example link appears only if its campus is in the data (and it has a budget).
  const exampleCampus = campuses.find((c) => c.key === EXAMPLE_SEARCH.campus);
  // The static picture is UdeM's (pipeline og_image.CAMPUS): the same campus as the example.
  const heroCampus = campuses.find((c) => c.key === HERO_CAMPUS)?.label ?? HERO_CAMPUS;
  const departure = departureWindow(commute.meta, s);
  const rippleCampuses: RippleCampus[] = campuses.map((c) => ({
    key: c.key,
    label: c.label,
    // One pin per campus, its first building, as in the static picture (Impeccable, M6a.2).
    pin: [commute.meta.campuses[c.key].destinations[0].lon, commute.meta.campuses[c.key].destinations[0].lat],
    medians: rippleMedians(commute, c.key),
    noData: rippleNoData(commute, residentIds, c.key),
  }));
  const exampleLabel =
    exampleCampus &&
    EXAMPLE_SEARCH.budget !== null &&
    s.example.label(
      exampleCampus.label,
      s.form.size.labels[EXAMPLE_SEARCH.size],
      EXAMPLE_SEARCH.budget,
      EXAMPLE_SEARCH.maxCommute,
    );
  return (
    <>
      <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
        {s.home.title}
      </h1>
      <p className="mt-3 max-w-prose text-ink-muted">{s.home.intro(Object.keys(commute.results).length)}</p>
      {/* The search first, under the headline, so a phone shows it on first load (M6c.1,
          owner); nothing preselected. */}
      <SearchForm
        id={FORM_ID}
        lang={lang}
        campuses={campuses.map((c) => ({ value: c.key, label: c.label }))}
        departure={departure}
        roomNote={s.form.size.roomNote(rent.meta)}
        className="mt-6"
      />
      {/* The commute ripple (M6a.2, owner) right below the form: the signature moment. First
          paint is the static picture (real UdeM medians, drawn by the pipeline's og-image step
          with the map's own classes); the live map takes its place once MapLibre has loaded. */}
      <CommuteRipple
        lang={lang}
        campuses={rippleCampuses}
        maxOptions={MAX_COMMUTE_MIN}
        initialCampus={HERO_CAMPUS}
        initialMax={EXAMPLE_SEARCH.maxCommute}
        formId={FORM_ID}
        staticCampus={HERO_CAMPUS}
        day={s.format.longDate(commute.meta.analysis_date)}
        departure={departure}
        maxTripMin={commute.meta.max_trip_min}
        noResidents={noResidents}
      >
        <Image
          src={heroMap}
          alt={s.home.heroAlt(heroCampus, EXAMPLE_SEARCH.maxCommute)}
          sizes="(min-width: 672px) 640px, calc(100vw - 2rem)"
          preload
          className="h-auto w-full"
        />
      </CommuteRipple>
      {exampleLabel && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2">
          <span className="text-ink-muted">{s.example.lead}</span>
          <Link
            href={`${PATHS[lang].results}?${searchQuery(EXAMPLE_SEARCH)}`}
            className="inline-flex min-h-11 items-center font-semibold text-link underline"
          >
            {exampleLabel}
          </Link>
        </p>
      )}
    </>
  );
}
