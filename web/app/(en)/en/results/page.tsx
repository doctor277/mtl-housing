import type { ResolvingMetadata } from "next";
import ResultsPage, { resultsMetadata } from "../../../_site/ResultsPage";

export function generateMetadata({ searchParams }: PageProps<"/en/results">, parent: ResolvingMetadata) {
  return resultsMetadata("en", searchParams, parent);
}

export default function Page({ searchParams }: PageProps<"/en/results">) {
  return <ResultsPage lang="en" searchParams={searchParams} />;
}
