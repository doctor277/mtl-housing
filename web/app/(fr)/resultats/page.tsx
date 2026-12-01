import type { ResolvingMetadata } from "next";
import ResultsPage, { resultsMetadata } from "../../_site/ResultsPage";

export function generateMetadata({ searchParams }: PageProps<"/resultats">, parent: ResolvingMetadata) {
  return resultsMetadata("fr", searchParams, parent);
}

export default function Page({ searchParams }: PageProps<"/resultats">) {
  return <ResultsPage lang="fr" searchParams={searchParams} />;
}
