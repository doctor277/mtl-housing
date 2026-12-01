// The sitemap (owner, M6a: the site is indexed): each page in French and English, with both
// language versions listed as alternates, so search engines tie the two together.
import type { MetadataRoute } from "next";
import { alternates, LANGS, PATHS, SITE_URL, SITEMAP_PAGES } from "@/lib/routes";

export default function sitemap(): MetadataRoute.Sitemap {
  return SITEMAP_PAGES.flatMap((page) =>
    LANGS.map((lang) => ({
      url: `${SITE_URL}${PATHS[lang][page]}`,
      alternates: {
        languages: Object.fromEntries(
          Object.entries(alternates(page)).map(([hreflang, path]) => [hreflang, `${SITE_URL}${path}`]),
        ),
      },
    })),
  );
}
