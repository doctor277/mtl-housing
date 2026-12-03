// Server-side reads of the pipeline outputs in public/data (the same files the map fetches).
// Server components only: this uses the file system. The files change only when the site is
// rebuilt, so the reads are cached for good ("use cache", Cache Components).

import { readFile } from "node:fs/promises";
import { cacheLife } from "next/cache";
import path from "node:path";
import type { CommuteFile } from "./commute";
import type { RentFile } from "./rent";
import type { Hood } from "./shortlist";
import type { VacantCheckFile } from "./vacantCheck";

async function readJson<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(path.join(process.cwd(), "public", "data", name), "utf-8")) as T;
}

export async function loadCommute(): Promise<CommuteFile> {
  "use cache";
  cacheLife("max");
  return readJson<CommuteFile>("commute.json");
}

export async function loadRent(): Promise<RentFile> {
  "use cache";
  cacheLife("max");
  return readJson<RentFile>("rent.json");
}

/** The zone check against CMHC's asking rents (M6c.3), for /sources. */
export async function loadVacantCheck(): Promise<VacantCheckFile> {
  "use cache";
  cacheLife("max");
  return readJson<VacantCheckFile>("vacant_check.json");
}

interface HoodProps extends Hood {
  no_residents: boolean;
}

async function loadHoodProps(): Promise<HoodProps[]> {
  "use cache";
  cacheLife("max");
  const geo = await readJson<{ features: { properties: HoodProps }[] }>("neighbourhoods.geojson");
  return geo.features.map((f) => f.properties);
}

/** Neighbourhoods with residents (the park quartier has none), properties only. */
export async function loadHoods(): Promise<Hood[]> {
  return (await loadHoodProps()).filter((p) => !p.no_residents).map(({ id, name, borough }) => ({ id, name, borough }));
}

/** How many neighbourhoods nobody lives in (the park quartier): no commute figure there. */
export async function countNoResidents(): Promise<number> {
  return (await loadHoodProps()).filter((p) => p.no_residents).length;
}
