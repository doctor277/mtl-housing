"use client";

// The first screen's signature moment (M6a.2, owner): the "commute ripple". Choosing a campus
// lights the island up neighbourhood by neighbourhood, in order of their median commute, over
// about 1.8 s; then the max-commute slider keeps lit only the ones within reach, with a live
// count. Real data (hero.json, written by the pipeline's og-image step from commute.json).
//
// - The island is always there, in one neutral grey; colour means "reached, and within the
//   max" (Impeccable, M6a.2). No commute data and the park nobody lives in each have their own look and key entry
//   (M6c.1, owner #26). The ripple shows every neighbourhood in its true colour as it is
//   reached, out to the campus's highest median (owner), then settles to the slider's filter.
// - First paint is the static picture (the same island, UdeM): MapLibre and hero.json load in
//   the background, then the live map takes its place. If they fail, take too long, or data
//   saver is on, the picture stays; the slider and count keep working (they need no map), and
//   only the campus buttons go.
// - No basemap, no tiles; a frame changes one number in MapLibre's global state, and the map
//   repaints only when the ripple passes another neighbourhood's median.
// - Reduced motion: no ripple, the final state at once.
// - The campus and the slider are the form's campus and max commute, both ways, from the
//   start (owner: one set of values). Without JavaScript the form is untouched and these
//   controls stay disabled.

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ExpressionSpecification, GeoJSONSource, Map as MlMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { BRAND_COLOUR, NEUTRAL_COLOUR, PAPER_COLOUR } from "@/lib/brand";
import { rippleCount } from "@/lib/commute";
import { BIN_UPPER_MIN, COMMUTE_COLOURS, NO_DATA_COLOUR, NO_RESIDENTS_COLOUR } from "@/lib/legend";
import type { Lang } from "@/lib/localized";
import type { MaxCommute } from "@/lib/search";
import { getStrings } from "@/lib/strings";

export interface RippleCampus {
  key: string;
  label: string;
  /** The campus pin, [lon, lat]: its first building, as in the static picture. */
  pin: [number, number];
  /** Every neighbourhood's median to this campus, for the count (no residents or no data
   * left out). */
  medians: number[];
  /** How many neighbourhoods with residents have no commute data (lib/commute rippleNoData): the key shows
   * "No commute data" only when there are some (M6c.1). */
  noData: number;
}

/** hero.json's codes (pipeline og_image, tested there): no commute data; nobody lives there
 * (the park, drawn as on the results map: owner, #26). -2 is over the trip limit, drawn like
 * any neighbourhood over the max. */
const HERO_NO_DATA = -1;
const HERO_NO_RESIDENTS = -3;
/** The results map's no-residents outline (QuartierMap.tsx "no-residents-line"). */
const PARK_LINE = "#333";

const RIPPLE_MS = 1800; // owner
const FADE_MS = 300; // the end: over-max neighbourhoods fade to grey (owner, #24)
const LOAD_TIMEOUT_MS = 8000; // past this, the static picture stays
/** The island, with a little sea around it (matches the static picture's framing). */
const ISLAND: [[number, number], [number, number]] = [
  [-73.98, 45.405],
  [-73.475, 45.705],
];

type Phase = "loading" | "live" | "static";

const noop = () => () => {};
/** True once the page's JavaScript runs (false in the server HTML). */
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

export default function CommuteRipple({
  lang,
  campuses,
  maxOptions,
  initialCampus,
  initialMax,
  formId,
  staticCampus,
  day,
  departure,
  maxTripMin,
  noResidents,
  children,
}: {
  lang: Lang;
  campuses: RippleCampus[];
  maxOptions: readonly MaxCommute[];
  initialCampus: string;
  initialMax: MaxCommute;
  formId: string;
  /** The campus the static picture shows. */
  staticCampus: string;
  day: string;
  departure: { start: string; end: string };
  maxTripMin: number;
  /** How many neighbourhoods nobody lives in (the park): the key's "No residents" entry. */
  noResidents: number;
  /** The static picture (first paint and fallback). */
  children: ReactNode;
}) {
  const s = getStrings(lang);
  const t = s.home.ripple;
  const hydrated = useHydrated();
  const [campus, setCampus] = useState(initialCampus);
  const [max, setMax] = useState(initialMax);
  const [phase, setPhase] = useState<Phase>("loading");
  const container = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const raf = useRef(0);
  // The latest choices, for the map's load handler and the form listener.
  const current = useRef({ campus, max });
  useEffect(() => {
    current.current = { campus, max };
  }, [campus, max]);

  const byKey = useMemo(() => new Map(campuses.map((c) => [c.key, c])), [campuses]);
  const parkKey = campuses[0].key;
  // On fallback the static picture is all there is: its campus, settled at the starting max
  // (the pipeline draws it so), and the count and key describe exactly that (Impeccable).
  const shownCampus = phase === "static" ? staticCampus : campus;
  const shownMax = phase === "static" ? initialMax : max;
  const chosen = byKey.get(shownCampus) ?? campuses[0];
  const count = rippleCount(chosen.medians, shownMax);
  const classLabels = s.commute.classLabels(BIN_UPPER_MIN, maxTripMin);
  const shownClasses = BIN_UPPER_MIN.map((u, i) => ({ u, colour: COMMUTE_COLOURS[i], label: classLabels[i] })).filter(
    (c) => c.u <= shownMax,
  );

  // The map's paint rule for one campus: the park → the results map's no-residents grey (its
  // dashed outline is its own layer); no commute data → the maps' no-data grey, from the
  // start (M6c.1); not reached yet (or over the trip limit) → the island's neutral grey; within
  // the max → the map's own colour class; reached but over the max → its colour while the
  // ripple runs, fading to grey as "fade" goes from 0 to 1 when it ends.
  const setRule = useCallback(
    (map: MlMap, key: string) => {
      const m: ExpressionSpecification = ["get", `m_${key}`];
      const colour = [
        "step",
        m,
        COMMUTE_COLOURS[0],
        ...BIN_UPPER_MIN.flatMap((u, i) => [u + 0.5, COMMUTE_COLOURS[i + 1]]),
      ] as unknown as ExpressionSpecification;
      map.setPaintProperty("fill", "fill-color", [
        "case",
        ["==", m, HERO_NO_RESIDENTS],
        NO_RESIDENTS_COLOUR,
        ["==", m, HERO_NO_DATA],
        NO_DATA_COLOUR,
        ["any", ["<", m, 0], [">", m, ["global-state", "t"]]],
        NEUTRAL_COLOUR,
        // Within the max by the shortlist's rule (rippleCount): m < max + 0.5.
        ["<", m, ["+", ["global-state", "max"], 0.5]],
        colour,
        ["interpolate", ["linear"], ["global-state", "fade"], 0, colour, 1, NEUTRAL_COLOUR],
      ]);
      const pin = byKey.get(key)?.pin;
      (map.getSource("pins") as GeoJSONSource).setData({
        type: "FeatureCollection",
        features: pin ? [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: pin } }] : [],
      });
    },
    [byKey],
  );

  // The ripple: the minute runs from 0 to the campus's highest median (ease-out: the near
  // neighbourhoods arrive first); then those over the max fade to grey over FADE_MS (owner)
  // and the slider's filter takes over.
  const ripple = useCallback(
    (key: string) => {
      const map = mapRef.current;
      if (!map) return;
      const clockText = getStrings(lang).home.ripple.clock;
      const showClock = (minute: number | null) => {
        const el = clockRef.current;
        if (!el) return;
        el.hidden = minute === null;
        // In tens, never past the trip limit (no median is over it).
        if (minute !== null) el.textContent = clockText(Math.min(maxTripMin, Math.max(10, Math.ceil(minute / 10) * 10)));
      };
      cancelAnimationFrame(raf.current);
      const medians = [...(byKey.get(key)?.medians ?? [])].sort((a, b) => a - b);
      const end = (medians.at(-1) ?? 0) + 1;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        map.setGlobalStateProperty("t", end);
        map.setGlobalStateProperty("fade", 1);
        showClock(null);
        return;
      }
      map.setGlobalStateProperty("fade", 0);
      map.setGlobalStateProperty("t", 0);
      let start: number | null = null; // the first frame's own timestamp
      let shown = -1;
      let fadeStart: number | null = null;
      const fade = (now: number) => {
        fadeStart ??= now;
        const k = Math.min(1, (now - fadeStart) / FADE_MS);
        map.setGlobalStateProperty("fade", 1 - (1 - k) ** 2); // ease-out
        if (k < 1) raf.current = requestAnimationFrame(fade);
      };
      const step = (now: number) => {
        start ??= now;
        const k = Math.min(1, (now - start) / RIPPLE_MS);
        const minute = end * (1 - (1 - k) ** 2);
        let reached = 0;
        while (reached < medians.length && medians[reached] <= minute) reached++;
        if (reached !== shown) {
          shown = reached;
          map.setGlobalStateProperty("t", minute);
        }
        if (k < 1) {
          showClock(minute);
          raf.current = requestAnimationFrame(step);
        } else {
          map.setGlobalStateProperty("t", end);
          showClock(null);
          raf.current = requestAnimationFrame(fade);
        }
      };
      raf.current = requestAnimationFrame(step);
    },
    [byKey, lang, maxTripMin],
  );

  // Load MapLibre and the data in the background, after the first paint.
  useEffect(() => {
    let cancelled = false;
    let map: MlMap | undefined;
    let ro: ResizeObserver | undefined;
    const giveUp = () => {
      if (cancelled) return;
      cancelled = true;
      map?.remove();
      setPhase("static");
    };
    const timer = window.setTimeout(giveUp, LOAD_TIMEOUT_MS);
    (async () => {
      // Data saver on: keep the static picture, load nothing more.
      if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) {
        giveUp();
        return;
      }
      try {
        const [maplibregl, geo] = await Promise.all([
          import("maplibre-gl"),
          fetch("/data/hero.json").then((r) => {
            if (!r.ok) throw new Error(String(r.status));
            return r.json();
          }),
        ]);
        if (cancelled || !container.current) return;
        maplibregl.setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
        map = new maplibregl.Map({
          container: container.current,
          style: {
            version: 8,
            sources: {},
            layers: [{ id: "paper", type: "background", paint: { "background-color": PAPER_COLOUR } }],
          },
          bounds: ISLAND,
          fitBoundsOptions: { padding: 4 },
          interactive: false,
          attributionControl: false, // the credit line is under the map
          fadeDuration: 0,
        });
        map.on("error", () => {
          if (!mapRef.current) giveUp();
        });
        map.on("load", () => {
          if (cancelled || !map) return;
          map.addSource("q", { type: "geojson", data: geo });
          map.addSource("pins", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          // Opaque, like the static picture, so the hand-off changes nothing on screen.
          map.addLayer({ id: "fill", type: "fill", source: "q" });
          map.addLayer({ id: "edge", type: "line", source: "q", paint: { "line-color": "#ffffff", "line-width": 0.6 } });
          // The park's dashed outline, as on the results map (owner, #26). Every campus codes
          // it the same, so the first campus's property picks it out.
          map.addLayer({
            id: "park",
            type: "line",
            source: "q",
            filter: ["==", ["get", `m_${parkKey}`], HERO_NO_RESIDENTS],
            paint: { "line-color": PARK_LINE, "line-width": 1, "line-dasharray": [2, 2] },
          });
          map.addLayer({
            id: "pins",
            type: "circle",
            source: "pins",
            paint: {
              "circle-radius": 6.5,
              "circle-color": BRAND_COLOUR, // owner: the campus pin in the brand colour
              "circle-stroke-color": "#ffffff",
              "circle-stroke-width": 2.5,
            },
          });
          map.setGlobalStateProperty("t", 0);
          map.setGlobalStateProperty("fade", 0);
          map.setGlobalStateProperty("max", current.current.max);
          setRule(map, current.current.campus);
          // Fit the island to the box as laid out now, and again if the box changes size
          // (rotation, window resize), so the live map frames it like the static picture.
          const fit = () => {
            map?.resize();
            map?.fitBounds(ISLAND, { padding: 4, animate: false });
          };
          fit();
          ro = new ResizeObserver(fit);
          ro.observe(container.current!);
          window.clearTimeout(timer);
          mapRef.current = map;
          setPhase("live");
          ripple(current.current.campus);
        });
      } catch {
        giveUp();
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(raf.current);
      ro?.disconnect();
      map?.remove();
      mapRef.current = null;
    };
  }, [parkKey, ripple, setRule]);

  // The form's campus and max commute (owner: one set of values). The form follows the hero
  // only once the user touches the hero (a campus or the slider): then it takes both of the
  // hero's values. Until then it stays as the server drew it, nothing preselected (M4, owner
  // #24). The hero follows the form's changes at any time.
  const writeFormFromHero = useCallback(
    (campusKey: string, maxValue: MaxCommute) => {
      const form = document.getElementById(formId) as HTMLFormElement | null;
      for (const [name, value] of [
        ["campus", campusKey],
        ["max", String(maxValue)],
      ]) {
        const field = form?.elements.namedItem(name);
        if (field instanceof RadioNodeList) field.value = value;
      }
    },
    [formId],
  );
  const chooseCampus = useCallback(
    (key: string) => {
      setCampus(key);
      const map = mapRef.current;
      if (map) {
        setRule(map, key);
        ripple(key);
      }
    },
    [ripple, setRule],
  );
  useEffect(() => {
    const f = document.getElementById(formId) as HTMLFormElement | null;
    if (!f) return;
    const onChange = (e: Event) => {
      const el = e.target as HTMLInputElement;
      const m = maxOptions.find((o) => String(o) === el.value);
      if (el.name === "max" && m !== undefined) setMax(m);
      if (el.name === "campus" && byKey.has(el.value) && el.value !== current.current.campus) chooseCampus(el.value);
    };
    f.addEventListener("change", onChange);
    return () => f.removeEventListener("change", onChange);
  }, [byKey, chooseCampus, formId, maxOptions]);
  useEffect(() => {
    mapRef.current?.setGlobalStateProperty("max", max);
  }, [max]);

  // The static picture shows only what it is: its campus at the starting max.
  const picture = phase === "static" || (phase === "loading" && campus === staticCampus && max === initialMax);
  const fallback = phase === "static";
  return (
    // Ruled off from the form above, and its campus row labelled, so its pressed campus never
    // reads as the form's choice (Impeccable, M6c.1).
    <section aria-label={t.sectionLabel} className="mt-10 border-t border-line pt-8">
      <p id="ripple-campus-label" className="mb-3 font-semibold">
        {t.campusLabel}
      </p>
      {/* On fallback a line takes the campus buttons' place, at their height: no layout jump
          (owner, #24). */}
      {fallback ? (
        <p role="status" className="flex min-h-12 items-center text-sm text-ink-muted">
          {t.unavailable}
        </p>
      ) : (
        <div role="group" aria-labelledby="ripple-campus-label" className="grid grid-cols-3 gap-2">
          {campuses.map((c) => (
            <button
              key={c.key}
              type="button"
              disabled={!hydrated}
              aria-pressed={c.key === campus}
              onClick={() => {
                writeFormFromHero(c.key, max);
                if (c.key !== campus) chooseCampus(c.key);
              }}
              className="min-h-12 rounded-control border border-control bg-surface px-2 leading-tight transition-colors duration-150 ease-out hover:bg-hover disabled:cursor-default aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-white"
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="relative mt-3 aspect-[9/4] overflow-hidden rounded-control border border-line bg-paper">
        {/* The static picture: first paint, and the fallback. */}
        <div className={picture ? "" : "invisible"}>{children}</div>
        {!picture && phase === "loading" && (
          <p className="absolute inset-0 flex items-center justify-center px-4 text-center text-sm text-ink-muted">
            {s.map.loadingMap}
          </p>
        )}
        <div
          ref={container}
          role="img"
          aria-label={s.home.heroAlt(chosen.label, shownMax)}
          aria-hidden={phase !== "live"}
          className={`absolute inset-0 transition-opacity duration-200 ease-out ${phase === "live" ? "opacity-100" : "opacity-0"}`}
        />
        <span
          ref={clockRef}
          hidden
          aria-hidden="true"
          className="absolute top-2 left-2 rounded-md border border-line bg-surface/90 px-2 text-sm font-semibold tabular-nums"
        />
      </div>
      <div className="mt-3">
        {/* On fallback the picture can't follow the slider: it stays in place (no layout
            jump), disabled at the picture's max. */}
        <div className="flex justify-between font-semibold">
          <span id="ripple-max-label">{s.form.maxCommute.legend}</span>
          <span aria-hidden="true" className="tabular-nums">
            {s.form.maxCommute.option(shownMax)}
          </span>
        </div>
        <input
          id="ripple-max"
          type="range"
          min={0}
          max={maxOptions.length - 1}
          step={1}
          value={Math.max(0, maxOptions.indexOf(shownMax))}
          disabled={!hydrated || fallback}
          aria-labelledby="ripple-max-label"
          aria-valuetext={s.form.maxCommute.option(shownMax)}
          onChange={(e) => {
            const m = maxOptions[Number(e.target.value)];
            setMax(m);
            writeFormFromHero(campus, m);
          }}
          className="h-11 w-full accent-ink"
        />
        <div aria-hidden="true" className="-mt-1 flex justify-between text-xs text-ink-muted tabular-nums">
          {maxOptions.map((m) => (
            <span key={m}>{m}</span>
          ))}
        </div>
        <p className="mt-3 font-semibold" aria-live="polite">
          {t.count(count, shownMax, chosen.label)}
        </p>
        {/* The colour key: only the colours on screen (Impeccable, M6a.2). */}
        <ul role="list" className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {shownClasses.map((c) => (
            <li key={c.u} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-3 rounded-sm" style={{ background: c.colour }} />
              {c.label}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-sm" style={{ background: NEUTRAL_COLOUR }} />
            {t.overMax(shownMax)}
          </li>
          {noResidents > 0 && (
            <li className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-3 rounded-sm outline-[1.5px] -outline-offset-1 outline-ink outline-dashed"
                style={{ background: NO_RESIDENTS_COLOUR }}
              />
              {s.resultsMap.noResidents}
            </li>
          )}
          {chosen.noData > 0 && (
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-3 rounded-sm" style={{ background: NO_DATA_COLOUR }} />
              {t.noData}
            </li>
          )}
        </ul>
        <p className="mt-2 text-sm text-pretty text-ink-muted">{t.note(day, departure.start, departure.end)}</p>
      </div>
      <p className="mt-1 text-xs text-pretty text-ink-muted">{s.map.attribution(false)}</p>
    </section>
  );
}
