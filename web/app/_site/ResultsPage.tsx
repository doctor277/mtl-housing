// Results: the shortlist (M4.2) and its map view (M4.3), in each language (M5.3b: /resultats,
// /en/results). Rules in lib/shortlist.ts (owner's M4 decisions). Cards first; the map is a
// second view the user switches to (decision 9). The view and sort toggles are links, "show
// more" and the detail panels are native <details>. The map and "Copy link" need JavaScript.
// Note: the results stream in Suspense, so this page as a whole also needs JavaScript to show
// them (reported to the owner in M5.1).
import type { Metadata, ResolvingMetadata } from "next";
import Link from "next/link";
import { type ReactNode, Suspense } from "react";
import { type BuildingOption, buildingOptions, type CommuteFile, campusOptions, departureWindow } from "@/lib/commute";
import { loadCommute, loadHoods, loadRent } from "@/lib/data";
import { inLang, type Lang } from "@/lib/localized";
import { PATHS } from "@/lib/routes";
import {
  MAX_COMMUTE_MIN,
  nextMaxCommute,
  parseBuilding,
  parseOpen,
  parseSearch,
  parseSort,
  parseView,
  type ResultsView,
  type Search,
  type SearchField,
  searchQuery,
} from "@/lib/search";
import { sharePreview, summaryLine } from "@/lib/share";
import { buildShortlist, type GroupKey, type ShortlistItem, type SortKey } from "@/lib/shortlist";
import { getStrings, type Strings } from "@/lib/strings";
import { hitAreaLink } from "./linkStyles";
import { pageMetadata } from "./metadata";
import HoodCard, { type CardContext } from "./results/HoodCard";
import ResultsMap, { type MapItem } from "./results/ResultsMap";
import ScrollToCard from "./results/ScrollToCard";
import ShareLink from "./results/ShareLink";
import SearchForm from "./SearchForm";

type Params = Promise<Record<string, string | string[] | undefined>>;

/** The search with its building (M6c.2: UdeM's, from `building=`), and the campus as the page
 * names it in commute statements: "UdeM", or "UdeM (Roger-Gaudry)" with a picked building. */
function withBuilding(
  search: Search,
  params: Awaited<Params>,
  commute: CommuteFile,
  campusLabel: string,
  s: Strings,
): { search: Search; buildings: BuildingOption[]; picked: { id: string; name: string } | null; label: string } {
  const buildings = buildingOptions(commute.meta, search.campus);
  const slug = parseBuilding(
    params,
    buildings.map((b) => b.slug),
  );
  const b = buildings.find((o) => o.slug === slug);
  if (!b) return { search, buildings, picked: null, label: campusLabel };
  const name = inLang(b.name, s.lang);
  return {
    search: { ...search, building: b.slug },
    buildings,
    picked: { id: b.id, name },
    label: s.commute.withBuilding(campusLabel, s.commute.buildingShort(b.id, name)),
  };
}

/** Link previews (M5.1, decision 4): the search's own title and description, in the page's
 * language, with the same search in the other language as its alternate. An invalid search
 * gets the page's plain title. The preview image (M6a) is the language's opengraph-image,
 * kept from `parent`: setting openGraph here would otherwise drop it. */
export async function resultsMetadata(
  lang: Lang,
  searchParams: Params,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const s = getStrings(lang);
  const [commute, params] = await Promise.all([loadCommute(), searchParams]);
  const campuses = campusOptions(commute, s);
  const parsed = parseSearch(
    params,
    campuses.map((c) => c.key),
  );
  if (!parsed.ok) return pageMetadata(lang, "results", `${s.results.title} · ${s.siteName}`);
  const campusLabel = campuses.find((c) => c.key === parsed.search.campus)!.label;
  const { search, label } = withBuilding(parsed.search, params, commute, campusLabel, s);
  const query = searchQuery(search, parseSort(params), parseView(params));
  const { title, description } = sharePreview(search, label, s);
  return {
    // The browser tab keeps the site name; the preview title doesn't (it shows og:site_name;
    // owner, M5.3b).
    ...pageMetadata(lang, "results", `${title} · ${s.siteName}`, query),
    description,
    openGraph: {
      title,
      description,
      type: "website",
      siteName: s.siteName,
      locale: s.meta.locale,
      images: (await parent).openGraph?.images ?? [],
    },
  };
}

/** Cards shown per group before "Show N more". */
const FIRST = 5;

// Standalone links: a 44 px hit area, like every other control.
const linkClass = "inline-flex min-h-11 items-center font-semibold text-link underline";

function invalidMessage(field: SearchField, s: Strings): string {
  if (field === "maxCommute") return s.results.invalid.maxCommute(MAX_COMMUTE_MIN);
  return s.results.invalid[field];
}

// searchParams is request data: it renders inside Suspense (Cache Components).
export default function ResultsPage({ lang, searchParams }: { lang: Lang; searchParams: Params }) {
  const t = getStrings(lang).results;
  return (
    <>
      {/* Outside the streamed part, so it shows when JavaScript is off (owner, M5.1). */}
      <noscript>
        <h1 className="text-2xl leading-tight font-semibold tracking-tight">{t.title}</h1>
        <p className="mt-4 font-semibold">{t.needsJavaScript}</p>
        {/* "Loading…" would never end without JavaScript. */}
        <style>{".results-loading{display:none}"}</style>
      </noscript>
      <Suspense fallback={<p className="results-loading text-ink-muted">{t.loading}</p>}>
        <ResultsBody lang={lang} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** Two or more links drawn like the form's choices; the current one is ink. The label sits on
 * its own line above them, so longer French labels never push a choice onto a row of its own,
 * and the buttons of every toggle line up (Impeccable, M5.3b). */
function LinkToggle({
  label,
  options,
  grid,
}: {
  label: string;
  options: { href: string; text: string; current: boolean }[];
  /** Equal columns, one row (UdeM's three buildings, M6c.2): labels wrap inside their button
   * instead of one button wrapping onto a row of its own, as in the form. */
  grid?: string;
}) {
  return (
    <nav aria-label={label}>
      <p className="text-sm text-ink-muted">{label}</p>
      <div className={`mt-1 gap-2 ${grid ? `grid ${grid}` : "flex flex-wrap"}`}>
        {options.map((o) => (
        <Link
          key={o.href}
          href={o.href}
          aria-current={o.current ? "true" : undefined}
          replace
          scroll={false}
          className={`flex min-h-11 items-center rounded-control border px-3 no-underline transition-colors duration-150 ease-out ${
            grid ? "justify-center py-1 text-center leading-tight text-balance" : ""
          } ${
            o.current ? "border-ink bg-ink font-semibold text-white" : "border-control bg-surface hover:bg-hover active:bg-hover"
          }`}
          >
            {o.text}
          </Link>
        ))}
      </div>
    </nav>
  );
}

function Group({
  heading,
  visualHeading,
  hint,
  items,
  card,
  openId,
  s,
}: {
  heading: string;
  visualHeading: boolean;
  hint?: string;
  items: ShortlistItem[];
  card: (item: ShortlistItem) => ReactNode;
  openId: string | null;
  s: Strings;
}) {
  const first = items.slice(0, FIRST);
  const rest = items.slice(FIRST);
  return (
    <section className="mt-8">
      <h2 className={visualHeading ? "text-lg font-semibold" : "sr-only"}>{heading}</h2>
      {hint && <p className="mt-1 text-sm text-ink-muted">{hint}</p>}
      {/* role="list": Safari drops the list role when list-style is none. */}
      <ol role="list" className="mt-3 flex flex-col gap-2">
        {first.map(card)}
      </ol>
      {rest.length > 0 && (
        <details className="group/more mt-2" open={rest.some((i) => i.id === openId)}>
          {/* The control stays where it is (keyboard focus isn't lost); only its label changes. */}
          <summary className="flex min-h-11 cursor-pointer list-none items-center font-semibold text-link underline [&::-webkit-details-marker]:hidden">
            <span className="group-open/more:hidden">{s.results.showMore(rest.length)}</span>
            <span className="hidden group-open/more:inline">{s.results.showFewer}</span>
          </summary>
          <ol role="list" start={FIRST + 1} className="flex flex-col gap-2">
            {rest.map(card)}
          </ol>
        </details>
      )}
    </section>
  );
}

async function ResultsBody({ lang, searchParams }: { lang: Lang; searchParams: Params }) {
  const s = getStrings(lang);
  const t = s.results;
  const resultsPath = PATHS[lang].results;
  const [commute, rent, hoods, params] = await Promise.all([loadCommute(), loadRent(), loadHoods(), searchParams]);
  const campuses = campusOptions(commute, s);
  const parsed = parseSearch(
    params,
    campuses.map((c) => c.key),
  );

  if (!parsed.ok) {
    return (
      <>
        <h1 className="text-2xl leading-tight font-semibold tracking-tight">{t.invalidTitle}</h1>
        <ul className="mt-4 list-disc pl-5 text-error">
          {parsed.errors.map((e) => (
            <li key={e}>{invalidMessage(e, s)}</li>
          ))}
        </ul>
        <p className="mt-6">
          <Link href={PATHS[lang].home} className={linkClass}>
            {t.changeSearch}
          </Link>
        </p>
      </>
    );
  }

  const campusLabel = campuses.find((c) => c.key === parsed.search.campus)!.label;
  // `label` names the campus in commute statements; with a picked building, it says which.
  const { search, buildings, picked, label } = withBuilding(parsed.search, params, commute, campusLabel, s);
  const sort = parseSort(params);
  const view = parseView(params);
  const openId = parseOpen(params);
  const list = buildShortlist(hoods, commute, rent, search, sort);
  const sizeLabel = s.form.size.labels[search.size];
  const ctx: CardContext = {
    s,
    campus: search.campus,
    campusMeta: commute.meta.campuses[search.campus],
    building: picked,
    commuteMeta: commute.meta,
    rentMeta: rent.meta,
    campusLabel,
    sizeLabel,
    room: list.mode === "room",
  };
  // One group's card renderer; a named function, not a component (react/display-name).
  const card = (group: GroupKey) =>
    function renderCard(item: ShortlistItem) {
      return (
        <HoodCard
          key={item.id}
          item={item}
          group={group}
          commute={commute.results[item.id]![search.campus]!}
          rentEntry={search.size === "room" ? null : (rent.results[item.id]?.[search.size] ?? null)}
          ctx={ctx}
          open={item.id === openId}
        />
      );
    };
  // Cheapest first only with a budget and something to sort (decisions 1, 8).
  const sortable = list.mode === "budget" && list.groups.some((g) => g.key !== "noData");
  // No results: one tap to the same search with the next max commute (M6c.1). None at the
  // longest: "Change search" is the way out there (owner). Only the commute can empty the
  // list now (M6c.2: rent never hides a neighbourhood).
  const nextMax = nextMaxCommute(search.maxCommute);
  const tryNext = nextMax !== null && (
    <Link
      href={`${resultsPath}?${searchQuery({ ...search, maxCommute: nextMax }, sort, view)}`}
      className="mt-4 inline-flex h-12 items-center rounded-control bg-ink px-6 font-semibold text-white no-underline transition-colors duration-150 ease-out hover:bg-ink-hover active:bg-ink-hover"
    >
      {t.tryMax(nextMax)}
    </Link>
  );
  const hasRents = list.mode !== "room" && list.groups.some((g) => g.items.some((i) => i.rent !== null));
  // "Change search" offers UdeM's buildings whichever campus is searched now: they show once
  // UdeM is picked there (CSS only).
  const udem = buildingOptions(commute.meta, "udem");
  const udemForm =
    udem.length > 0
      ? {
          legend: s.form.building.legend(campuses.find((c) => c.key === "udem")!.label),
          options: udem.map((b) => ({ value: b.slug, label: s.commute.buildingShort(b.id, inLang(b.name, lang)) })),
        }
      : undefined;
  const headings: Record<GroupKey, string> = t.groups;
  const hints: Partial<Record<GroupKey, string>> = { noData: t.groupHint.noData };
  // UdeM's building (M6c.2, owner): at the top of the results, kept in the URL; the fastest
  // building per home is the default and writes no parameter.
  const buildingToggle = buildings.length > 0 && (
    <LinkToggle
      label={s.form.building.legend(campusLabel)}
      grid="grid-cols-3 sm:max-w-md"
      options={[
        { slug: undefined, text: s.form.building.fastest },
        ...buildings.map((b) => ({ slug: b.slug, text: s.commute.buildingShort(b.id, inLang(b.name, lang)) })),
      ].map((o) => ({
        href: `${resultsPath}?${searchQuery({ ...search, building: o.slug }, sort, view)}`,
        text: o.text,
        current: o.slug === search.building,
      }))}
    />
  );
  const sortToggle = (
    <LinkToggle
      label={t.sort.label}
      options={(["commute", "rent"] as const).map((key: SortKey) => ({
        href: `${resultsPath}?${searchQuery(search, key)}`,
        text: t.sort[key],
        current: key === sort,
      }))}
    />
  );
  const viewToggle = (
    <LinkToggle
      label={t.view.label}
      options={(["list", "map"] as const).map((key: ResultsView) => ({
        href: `${resultsPath}?${searchQuery(search, sort, key)}`,
        text: t.view[key],
        current: key === view,
      }))}
    />
  );

  return (
    <>
      <h1 className="text-2xl leading-tight font-semibold tracking-tight">{t.title}</h1>
      <p className="mt-2 text-ink-muted">{summaryLine(search, label, s)}</p>

      {/* "Change search" and "Copy link" on one row, so the answer starts higher (design review
          DR5-1); the opened form takes the whole width and "Copy link" follows it. */}
      <div className="mt-2 flex flex-wrap items-start gap-x-6">
        <details className="open:w-full">
          <summary className="flex min-h-11 cursor-pointer list-none items-center font-semibold text-link underline [&::-webkit-details-marker]:hidden">
            {t.changeSearch}
          </summary>
          <SearchForm
            lang={lang}
            campuses={campuses.map((c) => ({ value: c.key, label: c.label }))}
            departure={departureWindow(commute.meta, s)}
            initial={search}
            roomNote={s.form.size.roomNote(rent.meta)}
            udemBuildings={udemForm}
            sort={sort}
            submitLabel={t.update}
            className="mt-4 mb-4 border-b border-line pb-8"
          />
        </details>
        {/* The clean link of this search (no empty budget, no open card; view and sort kept). */}
        <ShareLink lang={lang} path={`${resultsPath}?${searchQuery(search, sort, view)}`} />
      </div>

      {list.roomEstimate !== null && (
        <div className="mt-4 flex flex-col gap-1">
          <p className="font-semibold">{t.roomNote(s.format.rent(list.roomEstimate))}</p>
          {list.roomWarning && <p>{t.roomWarning(s.format.rent(list.roomEstimate))}</p>}
        </div>
      )}

      {buildingToggle && <div className="mt-4">{buildingToggle}</div>}

      {/* Stacked on phones; side by side from sm (DR5-1). Labels stay above (Impeccable). */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:gap-8">
        {viewToggle}
        {view === "list" && sortable && sortToggle}
      </div>

      {/* The map's popups don't badge plain estimates either (decision 16); in the map view this
          line sits under the legend instead (DR5-3). */}
      {/* One paragraph, so the short first sentence shares a line with the second: no more
          space above the first card than needed (DESIGN.md, DR5-1; Impeccable, M6a). */}
      {view === "list" && hasRents && (
        <p className="mt-4 text-sm text-ink-muted">
          {t.allEstimates} {t.sameAreaRent}
        </p>
      )}

      {/* Nothing fits the budget: say it before the list opens on "Above your budget"
          (Impeccable, M6c.2). In both views: the map's colours don't say it either. */}
      {list.mode === "budget" && list.groups.length > 0 && !list.groups.some((g) => g.key === "fits") && (
        <p className="mt-6 font-semibold">{t.noneFitsBudget(search.maxCommute)}</p>
      )}

      {view === "list" &&
        list.groups.map((g) => (
          <Group
            key={g.key}
            heading={headings[g.key]}
            visualHeading={g.key !== "all"}
            hint={g.key === "all" ? undefined : hints[g.key]}
            items={g.items}
            card={card(g.key)}
            openId={openId}
            s={s}
          />
        ))}

      {view === "list" && openId && list.groups.some((g) => g.items.some((i) => i.id === openId)) && (
        <ScrollToCard id={openId} />
      )}

      {view === "map" && (
        <ResultsMap
          // A new map for each search: the map reads which neighbourhoods are in the results
          // once, when it loads, and a link (building, "Try {next} min") keeps it mounted.
          key={searchQuery(search)}
          lang={lang}
          campus={search.campus}
          building={picked?.id ?? null}
          campusLabel={label}
          size={search.size === "room" ? null : search.size}
          maxCommute={search.maxCommute}
          maxTripMin={commute.meta.max_trip_min}
          rentLevel={search.size === "room" ? null : rent.meta.montreal[search.size].statcan_asking}
          rentStep={rent.meta.rounding.step}
          items={list.groups.flatMap((g) =>
            g.items.map((i): MapItem => ({ id: i.id, group: g.key, minutes: i.minutes, rent: i.rent, label: i.label })),
          )}
          excluded={list.excluded}
          detailsBase={`${resultsPath}?${searchQuery(search, sort)}`}
          rentDataLine={search.size === "room" ? null : s.rent.dataLine(rent.meta)}
          estimatesNote={hasRents ? `${t.allEstimates} ${t.sameAreaRent}` : null}
        />
      )}

      {/* Empty only when nothing is within the max commute (M6c.2: never because of rent). */}
      {list.groups.length === 0 && (
        <div className="mt-8">
          {list.tooFar === 0 ? (
            <p className="font-semibold">{t.noCommuteData(label)}</p>
          ) : (
            <>
              <p className="font-semibold">{t.noneWithin(search.maxCommute, label)}</p>
              {tryNext}
            </>
          )}
        </div>
      )}

      {list.hiddenNoCommute > 0 && (
        <p className="mt-6 text-sm text-ink-muted">{t.hiddenNoCommute(list.hiddenNoCommute, label)}</p>
      )}

      {/* One line to the listing page, under any results (M6c.3). */}
      {list.groups.length > 0 && (
        <p className="mt-8 border-t border-line pt-4">
          {t.checkListingLead}{" "}
          <Link href={PATHS[lang].checkListing} className={hitAreaLink}>
            {t.checkListingLink}
          </Link>
        </p>
      )}
    </>
  );
}
