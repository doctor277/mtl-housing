// One shortlist card (name, commute, rent, reliability badge). Tapping it opens the detail
// panel in place: commute (median, range, buildings, flags, source) and rent (estimate,
// CMHC basis, source, data dates). A native <details>: opening it needs no script of its own
// (the results page as a whole needs JavaScript, see web/DESIGN.md). Wording in the page's
// language (ctx.s, M5.3b).
import {
  type CampusMeta,
  type CampusResult,
  type CommuteFile,
  departureWindow,
  searchTimes,
  type TimeBlock,
} from "@/lib/commute";
import { inLang } from "@/lib/localized";
import { isLowReliability, type RentEntry, type RentMeta } from "@/lib/rent";
import { cardBadge, type GroupKey, type ShortlistItem } from "@/lib/shortlist";
import type { Strings } from "@/lib/strings";

export interface CardContext {
  /** The page's strings (its language). */
  s: Strings;
  campus: string;
  /** Short campus name, "UdeM". */
  campusLabel: string;
  campusMeta: CampusMeta;
  /** The picked building (M6c.2): its id and full name in the page's language; null = the
   * fastest building for each home. */
  building: { id: string; name: string } | null;
  commuteMeta: CommuteFile["meta"];
  rentMeta: RentMeta;
  sizeLabel: string;
  room: boolean;
}

/** Whole minutes, or null when over the routing limit ("more than 2 hours"). */
function wholeMinutes(v: number | null): number | null {
  return v === null ? null : Math.round(v);
}

/** A building's median as shown: "27 min" or "more than 2 hours"; null = no data. */
function buildingTime(b: TimeBlock, maxMin: number, s: Strings): string | null {
  if (b.median !== null) return s.card.minutes(Math.round(b.median));
  return b.over_max.includes("median") ? s.detail.overMax(maxMin) : null;
}

function CommuteDetail({ r, ctx, minutes }: { r: CampusResult; ctx: CardContext; minutes: number }) {
  const { s } = ctx;
  const t = s.detail;
  const max = ctx.commuteMeta.max_trip_min;
  const dests = ctx.campusMeta.destinations;
  const { start, end } = departureWindow(ctx.commuteMeta, s);
  const target = ctx.building
    ? t.toPlace(ctx.building.name)
    : dests.length > 1
      ? t.toClosestBuilding(ctx.campusLabel)
      : t.toPlace(inLang(dests[0].name, s.lang));
  // The picked building's own range and flags (M6c.2); the shortlist only shows a card when
  // they exist.
  const b = searchTimes(r, ctx.building?.id ?? null)!;
  // p10 ≤ median ≤ the max commute, so p10 is always a number here.
  const lines: string[] = [t.median(minutes, target, start, end), t.range(Math.round(b.p10!), wholeMinutes(b.p90), max)];
  if (dests.length > 1) {
    const parts = dests.flatMap((d) => {
      const one = r.by_destination[d.id];
      const time = one ? buildingTime(one, max, s) : null;
      return time ? [{ name: inLang(d.name, s.lang), time }] : [];
    });
    if (parts.length) lines.push(t.buildings(parts));
  }
  if (b.flags.includes("low_sample")) lines.push(t.lowSample(r.n_points));
  if (b.flags.includes("many_unreachable") && b.unreachable_share !== null) {
    lines.push(t.manyUnreachable(Math.round(b.unreachable_share * 100), max));
  }
  return (
    <section>
      <h3 className="font-semibold">{t.commuteHeading}</h3>
      {lines.map((l) => (
        <p key={l} className="mt-1">
          {l}
        </p>
      ))}
      <p className="mt-2 text-ink-muted">{t.commuteSource}</p>
    </section>
  );
}

function RentDetail({ e, ctx }: { e: RentEntry | null; ctx: CardContext }) {
  const { s } = ctx;
  const heading = <h3 className="font-semibold">{s.detail.rentHeading(ctx.sizeLabel)}</h3>;
  if (ctx.room) {
    return (
      <section>
        {heading}
        <p className="mt-1">{s.rent.roomLine(ctx.rentMeta)}</p>
      </section>
    );
  }
  const entry: RentEntry = e ?? { estimate: null, label: "none", grade: null, coverage_pct: null, cmhc_areas: [] };
  return (
    <section>
      {heading}
      <p className="mt-1">
        {entry.estimate !== null && (
          <span className="font-semibold tabular-nums">{s.card.perMonth(s.format.rent(entry.estimate))} · </span>
        )}
        {s.rent.badges[entry.label]}
      </p>
      <p className="mt-1">{s.rent.detailLine(entry, ctx.rentMeta)}</p>
      {s.rent.extraLines(entry, ctx.rentMeta).map((l) => (
        <p key={l} className="mt-1">
          {l}
        </p>
      ))}
      {entry.estimate !== null && <p className="mt-2 text-ink-muted">{s.rent.sourceLine}</p>}
      <p className="mt-1 text-ink-muted">{s.rent.dataLine(ctx.rentMeta)}</p>
    </section>
  );
}

/** Only real caveats get a badge on the card; "Estimate" is said once above the list
 * (owner, M4.2). An outline, never colour: solid for a wider area, dashed for weaker data. */
function Badge({ label, s }: { label: RentEntry["label"]; s: Strings }) {
  const dashed = isLowReliability(label) || label === "none";
  return (
    <span
      className={`inline-block rounded-full border border-control px-2 text-sm leading-6 text-ink ${
        dashed ? "border-dashed" : ""
      }`}
    >
      {s.rent.badges[label]}
    </span>
  );
}

export default function HoodCard({
  item,
  group,
  commute,
  rentEntry,
  ctx,
  open = false,
}: {
  item: ShortlistItem;
  /** The card's group: under "Too little data to compare" the "Not enough data" badge would
   * repeat the heading (owner, #27). */
  group: GroupKey;
  commute: CampusResult;
  rentEntry: RentEntry | null;
  ctx: CardContext;
  /** Open on load: the card a map popup's "Show details" pointed to. */
  open?: boolean;
}) {
  const { s } = ctx;
  const badge = ctx.room ? null : cardBadge(item.label, group);
  return (
    <li id={`hood-${item.id}`} className="scroll-mt-4">
      <details className="group rounded-control border border-control bg-surface" open={open}>
        {/* Grid: name | minutes | chevron, then borough | rent, then the badge on its own line,
            so a wide badge never squeezes the names. */}
        <summary className="grid min-h-12 cursor-pointer list-none grid-cols-[1fr_auto_auto] items-baseline gap-x-3 gap-y-1 rounded-control p-4 transition-colors duration-150 ease-out hover:bg-hover active:bg-hover [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 leading-snug font-semibold">{item.name}</span>
          <span className="text-right font-semibold tabular-nums">{s.card.minutes(item.minutes)}</span>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="row-span-3 size-5 self-start text-ink-muted transition-transform duration-150 ease-out group-open:rotate-180"
          >
            <path d="M5 7.5 10 12.5 15 7.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="min-w-0 text-sm text-ink-muted">{item.borough !== item.name ? item.borough : ""}</span>
          <span className="text-right tabular-nums">{!ctx.room && item.rent !== null ? s.format.rent(item.rent) : ""}</span>
          {badge && (
            <span className="col-span-2 justify-self-end">
              <Badge label={badge} s={s} />
            </span>
          )}
        </summary>
        <div className="flex flex-col gap-4 border-t border-line px-4 pt-3 pb-4 text-sm leading-relaxed">
          <CommuteDetail r={commute} ctx={ctx} minutes={item.minutes} />
          <RentDetail e={rentEntry} ctx={ctx} />
        </div>
      </details>
    </li>
  );
}
