// The shortlist (M4.2): which neighbourhoods a search shows, in which group, in which order.
// Rules: docs/ROADMAP.md, "M4 decisions" 1–5 and 8; M6c.2: rent never hides a neighbourhood,
// only the max commute does. Pure functions, no text: wording lives in lib/strings.

import { buildingOptions, type CommuteFile, searchTimes } from "./commute";
import type { BedroomType, LabelKey, RentFile } from "./rent";
import type { Search } from "./search";

/** A neighbourhood with residents (neighbourhoods.geojson, no_residents false). */
export interface Hood {
  id: string;
  name: string;
  borough: string;
}

export type SortKey = "commute" | "rent";

/** With a budget (M6c.2, owner): "fits" at or below it, "over" above it however far, "noData"
 * too little data to compare. "all" without a budget, and for rooms. */
export type GroupKey = "fits" | "over" | "all" | "noData";

export interface ShortlistItem extends Hood {
  /** Median commute, unrounded (sorting). */
  median: number;
  /** Median commute as shown: whole minutes. */
  minutes: number;
  /** Rent as shown (rent.json is already rounded to $25), or null = not enough data. Rooms: null. */
  rent: number | null;
  label: LabelKey | null;
}

/** Why a neighbourhood is left out: only the commute (M6c.2: never the rent). */
export type ExcludedReason = "tooFar" | "noCommute";

/** The results map's legend rows for what's left out (M6c.1), from the reasons actually on the
 * map: the light grey for over the max, the no-data grey only when some neighbourhood has no
 * commute data. */
export function outLegend(excluded: Record<string, ExcludedReason>): { tooFar: boolean; noCommute: boolean } {
  const reasons = new Set(Object.values(excluded));
  return { tooFar: reasons.has("tooFar"), noCommute: reasons.has("noCommute") };
}

export interface Shortlist {
  mode: "budget" | "noBudget" | "room";
  /** Non-empty groups, in display order. */
  groups: { key: GroupKey; items: ShortlistItem[] }[];
  /** Neighbourhoods within the max commute: every one is shown. */
  withinCommute: number;
  /** Over the max commute, including "more than 2 h". */
  tooFar: number;
  /** No commute data for this campus: hidden, and said so under the results (decision 4). */
  hiddenNoCommute: number;
  /** Why each neighbourhood left out is out (the map view's popups). */
  excluded: Record<string, ExcludedReason>;
  /** Rooms: the one Greater Montréal figure, and whether it is above the budget (decision 5). */
  roomEstimate: number | null;
  roomWarning: boolean;
}

/** The reliability badge a card shows, or null: only real caveats (owner, M4.2), and never
 * "not enough data" under "Too little data to compare", which already says it (owner, #27). */
export function cardBadge(label: LabelKey | null, group: GroupKey): LabelKey | null {
  if (label === null || label === "neighbourhood") return null;
  if (label === "none" && group === "noData") return null;
  return label;
}

/** Where a rent goes against a budget (decision 2). `rent` is the rounded rent the user sees.
 * Anything above the budget is "over", however far (M6c.2: never hidden). */
export function rentGroup(rent: number | null, budget: number): "fits" | "over" | "noData" {
  if (rent === null) return "noData";
  return rent <= budget ? "fits" : "over";
}

const byName = (a: ShortlistItem, b: ShortlistItem) => a.name.localeCompare(b.name, "fr");
const byCommute = (a: ShortlistItem, b: ShortlistItem) => a.median - b.median || byName(a, b);
const byRent = (a: ShortlistItem, b: ShortlistItem) =>
  (a.rent ?? Infinity) - (b.rent ?? Infinity) || byCommute(a, b);

export function buildShortlist(
  hoods: Hood[],
  commute: CommuteFile,
  rent: RentFile,
  search: Search,
  sort: SortKey,
): Shortlist {
  const room = search.size === "room";
  const mode = room ? "room" : search.budget === null ? "noBudget" : "budget";
  const out: Shortlist = {
    mode,
    groups: [],
    withinCommute: 0,
    tooFar: 0,
    hiddenNoCommute: 0,
    excluded: {},
    roomEstimate: room ? rent.meta.room.estimate : null,
    roomWarning: room && search.budget !== null && search.budget < rent.meta.room.estimate,
  };

  // The picked building's own times (M6c.2); an unknown one means the campus's.
  const building = buildingOptions(commute.meta, search.campus).find((b) => b.slug === search.building)?.id ?? null;
  const groups: Record<GroupKey, ShortlistItem[]> = { fits: [], over: [], all: [], noData: [] };
  for (const hood of hoods) {
    const c = searchTimes(commute.results[hood.id]?.[search.campus], building);
    if (!c || (c.median === null && !c.over_max.includes("median"))) {
      out.hiddenNoCommute++;
      out.excluded[hood.id] = "noCommute";
      continue;
    }
    // Compared as shown, in whole minutes; "more than 2 h" is over every button.
    if (c.median === null || Math.round(c.median) > search.maxCommute) {
      out.tooFar++;
      out.excluded[hood.id] = "tooFar";
      continue;
    }
    out.withinCommute++;
    const item: ShortlistItem = { ...hood, median: c.median, minutes: Math.round(c.median), rent: null, label: null };
    if (room) {
      groups.all.push(item);
      continue;
    }
    const entry = rent.results[hood.id]?.[search.size as BedroomType];
    item.rent = entry?.estimate ?? null;
    item.label = entry?.label ?? "none";
    // No budget: one list, no groups (decision 8). Missing rent keeps its "Not enough data"
    // badge but isn't moved to the bottom: there is no budget it fails to be checked against.
    if (search.budget === null) {
      groups.all.push(item);
      continue;
    }
    groups[rentGroup(item.rent, search.budget)].push(item);
  }

  const order: GroupKey[] = mode === "budget" ? ["fits", "over", "noData"] : ["all"];
  for (const key of order) {
    // Cheapest first only with a budget (decision 1). Rooms, "not enough data" and searches
    // without a budget sort by commute only (decisions 3, 5, 8).
    const cmp = sort === "rent" && mode === "budget" && key !== "noData" ? byRent : byCommute;
    if (groups[key].length) out.groups.push({ key, items: groups[key].sort(cmp) });
  }
  return out;
}
