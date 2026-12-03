import ListingCheckPage from "../../_site/ListingCheckPage";
import { pageMetadata } from "../../_site/metadata";
import { fr } from "@/lib/strings";

export const metadata = pageMetadata("fr", "checkListing", `${fr.checkListing.title} · ${fr.siteName}`);

export default function Page() {
  return <ListingCheckPage lang="fr" />;
}
