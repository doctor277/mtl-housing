"use client";
// The header link to the same page in the other language (owner's M5 decision 7): it keeps the
// current search, and there is no automatic redirect. A plain link: each language has its own
// root layout, so the switch is a full page load. Without JavaScript it still goes to the twin
// page, only without the search; with it, the current query (kept up to date as the sort, view
// and address bar change) is added. Before the page has loaded, SiteFrame's inline script
// (KEEP_QUERY_SCRIPT) adds the query to the server's link (M6c.2).
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import type { Lang } from "@/lib/localized";
import { keepsQuery, switchPath } from "@/lib/routes";

const linkClass = "inline-flex min-h-11 items-center font-semibold text-link underline";

function SwitchLink({
  href,
  label,
  toLang,
  keepQuery = false,
}: {
  href: string;
  label: string;
  toLang: Lang;
  /** The server's link on a results page: the inline script adds the query to it. */
  keepQuery?: boolean;
}) {
  return (
    <a
      href={href}
      hrefLang={toLang}
      lang={toLang}
      className={linkClass}
      data-keep-query={keepQuery || undefined}
      // The inline script may have added the query before hydration.
      suppressHydrationWarning={keepQuery}
    >
      {label}
    </a>
  );
}

function WithQuery({ label, toLang }: { label: string; toLang: Lang }) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return <SwitchLink href={switchPath(pathname, query ? `?${query}` : "")} label={label} toLang={toLang} />;
}

function WithoutQuery({ label, toLang }: { label: string; toLang: Lang }) {
  const pathname = usePathname();
  return <SwitchLink href={switchPath(pathname, "")} label={label} toLang={toLang} keepQuery={keepsQuery(pathname)} />;
}

export default function LanguageSwitch({ label, toLang }: { lang: Lang; label: string; toLang: Lang }) {
  return (
    <Suspense fallback={<WithoutQuery label={label} toLang={toLang} />}>
      <WithQuery label={label} toLang={toLang} />
    </Suspense>
  );
}
