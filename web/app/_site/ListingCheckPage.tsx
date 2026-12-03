// How to check a listing (M6c.3, owner): what our neighbourhood estimates can't tell you about
// one apartment, and how to check it, each point from an official page (lib/listingCheck.ts),
// linked under it in the page's language. Wording in lib/strings.
import { loadCommute } from "@/lib/data";
import { LISTING_LINKS, type ListingLinkId } from "@/lib/listingCheck";
import type { Lang } from "@/lib/localized";
import { getStrings } from "@/lib/strings";
import { hitAreaLinkSmall } from "./linkStyles";
import Section from "./Section";

/** "Source: <the official page>", under the point it supports. */
function Sources({ ids, lang }: { ids: ListingLinkId[]; lang: Lang }) {
  const t = getStrings(lang).checkListing;
  return (
    <p className="text-sm text-ink-muted">
      {t.sourceLabel}{" "}
      {ids.map((id, i) => (
        <span key={id}>
          {i > 0 && " · "}
          <a href={LISTING_LINKS[id][lang]} className={hitAreaLinkSmall}>
            {t.links[id]}
          </a>
        </span>
      ))}
    </p>
  );
}

export default async function ListingCheckPage({ lang }: { lang: Lang }) {
  const s = getStrings(lang);
  const t = s.checkListing;
  const commute = await loadCommute();
  const day = s.format.longDate(commute.meta.analysis_date);

  return (
    <article className="max-w-prose leading-relaxed">
      <h1 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">{t.title}</h1>
      <p className="mt-3 text-ink-muted">{t.lead}</p>

      <Section heading={t.trip.heading} id="trip">
        <p>{t.trip.text(day)}</p>
        <Sources ids={["stmPlanner"]} lang={lang} />
      </Section>

      <Section heading={t.included.heading} id="included">
        <p>{t.included.text}</p>
        <Sources ids={["talLease"]} lang={lang} />
      </Section>

      <Section heading={t.visit.heading} id="visit">
        <ul role="list" className="flex list-disc flex-col gap-2 pl-5">
          {t.visit.items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
        <Sources ids={["spvmFraud"]} lang={lang} />
        <p>{t.visit.deposit}</p>
        <Sources ids={["talRent"]} lang={lang} />
      </Section>

      <Section heading={t.previousRent.heading} id="previous-rent">
        <p>{t.previousRent.notice}</p>
        <p>{t.previousRent.deadlines}</p>
        <Sources ids={["talNewLessee"]} lang={lang} />
      </Section>

      <p className="mt-10 text-sm text-ink-muted">{t.closing}</p>
    </article>
  );
}
