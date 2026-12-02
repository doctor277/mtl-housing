"use client";

// Vercel Web Analytics with the path only (M6c.1, lib/analytics.ts). A client component because
// beforeSend is a function, which a server component can't pass down.
import { Analytics } from "@vercel/analytics/next";
import { pathOnly } from "@/lib/analytics";

export default function SiteAnalytics() {
  return <Analytics beforeSend={pathOnly} />;
}
