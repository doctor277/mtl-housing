import ListingCheckPage from "../../../_site/ListingCheckPage";
import { pageMetadata } from "../../../_site/metadata";
import { en } from "@/lib/strings";

export const metadata = pageMetadata("en", "checkListing", `${en.checkListing.title} · ${en.siteName}`);

export default function Page() {
  return <ListingCheckPage lang="en" />;
}
