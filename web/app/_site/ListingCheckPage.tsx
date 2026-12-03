// How to check a listing (M6c.3, owner): what our neighbourhood estimates can't tell you about
// one apartment, and how to check it, each point from an official page (lib/listingCheck.ts),
// linked under it in the page's language. Wording in lib/strings.
import { loadCommute } from "@/lib/data";
import { LISTING_LINKS, type ListingLinkId } from "@/lib/listingCheck";
import type { Lang } from "@/lib/localized";
import { getStrings } from "@/lib/strings";
import { hitAreaLinkSmall } from "./linkStyles";
import Section from "./Section";

/** "Source:" then the official page, under the point it supports. The label has its own
 * line, so every source wraps alike: most page titles don't fit beside it on a phone
 * (Impeccable, M6c.3). */
function Source({ id, lang }: { id: ListingLinkId; lang: Lang }) {
  const t = getStrings(lang).checkListing;
  return (
    <p className="text-sm text-ink-muted">
      <span className="block">{t.sourceLabel}</span>
      <a href={LISTING_LINKS[id][lang]} className={hitAreaLinkSmall}>
        {t.links[id]}
      </a>
    </p>
  );
}

export default async function ListingCheckPage({ lang }: { lang: Lang }) {
  const s = getStrings(lang);
  const t = s.checkListing;
  const commute = await loadCommute();
  const day = s.format.longDate(commute.meta.analysis_date);

  return (
    <article className="max-w-prose leading-relaxed text-pretty">
      <h1 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">{t.title}</h1>
      <p className="mt-3 text-ink-muted">{t.lead}</p>

      {/* In the order a renter meets them: the trip, the visit, the money, the lease. */}
      <Section heading={t.trip.heading} id="trip">
        <p>{t.trip.text(day)}</p>
        <Source id="stmPlanner" lang={lang} />
      </Section>

      <Section heading={t.visit.heading} id="visit">
        <ul role="list" className="flex list-disc flex-col gap-2 pl-5">
          {t.visit.items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
        <Source id="spvmFraud" lang={lang} />
      </Section>

      <Section heading={t.deposit.heading} id="deposit">
        <p>{t.deposit.text}</p>
        <Source id="talRent" lang={lang} />
      </Section>

      <Section heading={t.included.heading} id="included">
        <p>{t.included.text}</p>
        <Source id="talLease" lang={lang} />
      </Section>

      <Section heading={t.previousRent.heading} id="previous-rent">
        <p>{t.previousRent.notice}</p>
        <p>{t.previousRent.deadlines}</p>
        <Source id="talNewLessee" lang={lang} />
      </Section>

      <p className="mt-10 text-sm text-ink-muted">{t.closing}</p>
    </article>
  );
}
