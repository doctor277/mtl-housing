// Sources and limitations (M5.2, owner's M5 decisions 11–14): the three required limitations,
// the validation summary, the commute and rent limits, every source with its link, licence and
// date, the credits, and the About block. Numbers come from commute.json and rent.json, or from
// lib/sources.ts (checked by its test against the files it cites); wording in lib/strings, in
// each language (M5.3b), with the publishers' French pages linked from the French page.
import { campusOptions, departureWindow } from "@/lib/commute";
import { loadCommute, loadRent, loadVacantCheck } from "@/lib/data";
import { inLang, type Lang } from "@/lib/localized";
import {
  LICENCE_URLS,
  METHODOLOGY_ASKING_URL,
  QUARTIERS_DOWNLOADED,
  SOURCES,
  type SourceId,
  sourceUrl,
  VALIDATION,
  VALIDATION_URL,
} from "@/lib/sources";
import { getStrings } from "@/lib/strings";
import { CHECK_UNITS, findings, totals, type Finding } from "@/lib/vacantCheck";
import { hitAreaLink, hitAreaLinkSmall } from "./linkStyles";
import Section from "./Section";

function Limitation({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="font-semibold">{heading}</h3>
      <p className="mt-1">{children}</p>
    </div>
  );
}

function Bullets({ items }: { items: string[] }) {
  return (
    <ul role="list" className="flex list-disc flex-col gap-2 pl-5">
      {items.map((i) => (
        <li key={i}>{i}</li>
      ))}
    </ul>
  );
}

export default async function SourcesPage({ lang }: { lang: Lang }) {
  const s = getStrings(lang);
  const t = s.sources;
  const [commute, rent, check] = await Promise.all([loadCommute(), loadRent(), loadVacantCheck()]);
  const meta = commute.meta;
  const r = rent.meta;
  const { start, end } = departureWindow(meta, s);
  const day = s.format.longDate(meta.analysis_date);
  const date = s.format.date;
  const campusLabel = Object.fromEntries(campusOptions(commute, s).map((c) => [c.key, c.label]));
  const feed = (name: string) => meta.gtfs_feeds.find((f) => f.name === name);

  // Each source's date, from the data files (the Ville de Montréal's from the manifest).
  const d = t.list.dates;
  const feedDate = (name: string) => {
    const f = feed(name);
    return f ? d.feed(date(f.start), date(f.end)) : null;
  };
  const dates: Record<SourceId, string | null> = {
    stm: feedDate("stm"),
    rem: feedDate("rem"),
    exo: feedDate("exo_trains"),
    osm: d.osm(date(meta.osm_date)),
    quartiers: d.downloaded(date(QUARTIERS_DOWNLOADED)),
    census: d.census,
    cmhc: d.cmhc(r.cmhc.period),
    cmhcTables: d.cmhcTables(check.meta.survey, date(check.meta.published)),
    statcanRent: d.statcanRent(r.statcan.quarter, date(r.statcan.released)),
  };
  const groups: [string, SourceId[]][] = [
    [t.list.commuteHeading, ["stm", "rem", "exo", "osm", "quartiers", "census"]],
    [t.list.rentHeading, ["cmhc", "statcanRent", "cmhcTables"]],
  ];

  // The zone check against asking rents (M6c.3).
  const a = t.asking;
  const counts = totals(check);
  const compared = counts.agree + counts.higher + counts.lower;
  const findingLine = (f: Finding) =>
    a.finding(
      f.zone,
      f.quartiers,
      f.cells.map((c) =>
        a.cell(a.sizes[c.unit], s.format.signedPct(c.gap), s.format.signedPct(c.low), s.format.signedPct(c.high)),
      ),
    );
  const [higher, lower] = [findings(check, "higher"), findings(check, "lower")];
  const premium = CHECK_UNITS.map((u) => s.format.signedPct(check.cma[u].premium)) as [string, string, string];

  // The attribution texts the pipeline writes into the data files (DATA_SOURCES.md wording),
  // once each: both files carry the same Ville de Montréal and census lines (M5.3a).
  const credits = [...new Set([...r.sources, ...check.meta.sources, ...meta.sources].map((c) => inLang(c, lang)))];

  const v = VALIDATION;
  const oos = VALIDATION.outOfSample;
  return (
    <article className="max-w-prose leading-relaxed">
      <h1 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">{t.title}</h1>
      <p className="mt-3 text-ink-muted">{t.lead}</p>

      <Section heading={t.limits.heading} id="limitations">
        <Limitation heading={t.limits.oldLeases.heading}>
          {t.limits.oldLeases.text(check.meta.survey, higher.length, lower.length)}
        </Limitation>
        <Limitation heading={t.limits.concordiaEast.heading}>
          {t.limits.concordiaEast.text(v.concordiaPeelWalk)}
        </Limitation>
        <Limitation heading={t.limits.firstWait.heading}>
          {t.limits.firstWait.text(v.mcgillRoute5.ours, v.mcgillRoute5.google, start, end)}
        </Limitation>
      </Section>

      <Section heading={t.validation.heading} id="validation">
        <p>{t.validation.method(s.format.longDate(v.googleDate), v.rule.pct, v.rule.minMinutes)}</p>
        <Bullets
          items={(Object.keys(v.passed) as (keyof typeof v.passed)[]).map((c) =>
            t.validation.campus(campusLabel[c] ?? c, v.passed[c].pass, v.passed[c].total),
          )}
        />
        <p>{t.validation.udemBuildings}</p>
        <p>{t.validation.udemRoute4(v.udemRoute4.googleFirst, v.udemRoute4.googleLikeForLike, v.udemRoute4.ours)}</p>
        <p>{t.validation.udemRoute3(v.udemRoute3.googleFirst, v.udemRoute3.googleFastest, v.udemRoute3.ours)}</p>
        <p>{t.validation.mcgillRoute5}</p>
        <p>{t.validation.inSample}</p>
        {/* The new-trips subsection, its heading tied to its text like a Limitation (Impeccable,
            M6a); the citation below closes the whole section. */}
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <h3 className="font-semibold">{t.validation.outOfSampleHeading}</h3>
            <p className="mt-1">{t.validation.outOfSample(s.format.longDate(oos.googleDate))}</p>
          </div>
          <p>{t.validation.batch1(oos.batch1.pass, oos.batch1.total)}</p>
          <p>
            {t.validation.desSources(
              oos.desSources.offMetres,
              oos.desSources.extraWalkMin,
              [...oos.changed],
              oos.fasterByMax,
            )}
          </p>
          <p>{t.validation.o3After(oos.o3After.ours, oos.o3After.google)}</p>
          <p>{t.validation.batch2(oos.batch2.pass, oos.batch2.total, oos.batch2.nearLimit)}</p>
        </div>
        <p className="text-sm text-ink-muted">
          {t.validation.citeLead(date(v.googleCollected.udem), date(v.googleCollected.others), date(oos.collected))}
          <a href={VALIDATION_URL} className={hitAreaLinkSmall}>
            {t.validation.citeLink}
          </a>
        </p>
      </Section>

      <Section heading={t.commute.heading} id="commute-limits">
        <Bullets
          items={[
            t.commute.oneMorning(start, end, day),
            t.commute.delays,
            t.commute.flatWalking(meta.walk_speed_kmh),
            t.commute.transfers,
            t.commute.buildings,
            t.commute.census,
            t.commute.maxTrip(meta.max_trip_min),
          ]}
        />
        {meta.out_of_scope.length > 0 && (
          <>
            <p>{t.commute.outOfScopeLead}</p>
            <Bullets items={meta.out_of_scope.map((o) => inLang(o.reason, lang))} />
          </>
        )}
      </Section>

      <Section heading={t.rent.heading} id="rent-limits">
        <Bullets
          items={[
            t.rent.method(r.cmhc.period, r.statcan.quarter),
            t.rent.experimental,
            t.rent.coverage,
            t.rent.rooms(s.format.rent(r.room.estimate), r.statcan.quarter),
          ]}
        />
        <p>{t.rent.crosswalkLead}</p>
        <Bullets items={r.crosswalk_notes.map((n) => t.rent.crosswalkNote(n.quartier_name, inLang(n.text, lang)))} />
      </Section>

      <Section heading={a.heading} id="asking-rents">
        {/* What is compared, then the answer; the citywide premium after it (Impeccable, M6c.3). */}
        <p>{a.what(check.meta.survey)}</p>
        <p>{a.summary(check.zones.length * CHECK_UNITS.length, check.zones.length, compared, counts.agree)}</p>
        {/* The leads count comparisons (zone and size) and zones; the bullets one line per zone. */}
        <p>{a.higherLead(counts.higher, higher.length)}</p>
        {higher.length > 0 && <Bullets items={higher.map(findingLine)} />}
        <p>{a.lowerLead(counts.lower, lower.length)}</p>
        {lower.length > 0 && <Bullets items={lower.map(findingLine)} />}
        <p>{a.noData(counts.no_data)}</p>
        <p>{a.citywide(...premium)}</p>
        <p>{a.limitsLead}</p>
        <Bullets items={a.limits} />
        <p className="text-sm text-ink-muted">
          <a href={METHODOLOGY_ASKING_URL} className={hitAreaLinkSmall}>
            {a.methodLink}
          </a>
        </p>
      </Section>

      <Section heading={t.list.heading} id="sources">
        <p>{t.list.lead}</p>
        {groups.map(([heading, ids]) => (
          <div key={heading}>
            <h3 className="font-semibold">{heading}</h3>
            {/* 32 px between sources: more than the 21 px the hit areas need (12 below a
                small link, 9 above the next name), and more than inside a source. */}
            <ul role="list" className="mt-2 flex flex-col gap-8">
              {ids.map((id) => {
                const src = SOURCES.find((x) => x.id === id)!;
                const item: { name: string; publisher: string; publisherUrl?: string; note?: string } =
                  t.list.items[id];
                const licence = (
                  <>
                    {t.list.licenceLabel}{" "}
                    <a href={LICENCE_URLS[lang][src.licence]} className={hitAreaLinkSmall}>
                      {t.list.licence[src.licence]}
                    </a>
                    .
                  </>
                );
                return (
                  <li key={id}>
                    <a href={sourceUrl(src, lang)} className={hitAreaLink}>
                      {item.name}
                    </a>
                    {/* Its links have the 44 px hit area of small text (owner, after #28). The
                        name's band reaches 9 px below its line and these reach 12 px above
                        theirs, so 24 px apart neither covers the other. */}
                    <span className="mt-6 block text-sm text-ink-muted">
                      {item.publisherUrl ? (
                        <a href={item.publisherUrl} className={hitAreaLinkSmall}>
                          {item.publisher}
                        </a>
                      ) : (
                        item.publisher
                      )}
                      . {dates[id]}
                      {!item.publisherUrl && <> {licence}</>}
                    </span>
                    {/* With a publisher link, the licence link gets its own line 24 px lower:
                        wrapped under it at 20 px, their hit areas would overlap. */}
                    {item.publisherUrl && <span className="mt-6 block text-sm text-ink-muted">{licence}</span>}
                    {item.note && <span className="block text-sm text-ink-muted">{item.note}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <p className="text-sm text-ink-muted">{t.list.creditsLead}</p>
        <ul role="list" className="flex flex-col gap-2 text-sm text-ink-muted">
          {credits.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </Section>

      <Section heading={t.about.heading} id="about">
        <p>{t.about.notAffiliated}</p>
        <p>{t.about.analytics}</p>
        <p>
          {t.about.contactLead}
          <a href={`mailto:${s.contactEmail}`} className={hitAreaLink}>
            {s.contactEmail}
          </a>
        </p>
      </Section>
    </article>
  );
}
