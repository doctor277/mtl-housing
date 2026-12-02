"use client";

// The first screen's signature moment (M6a.2, owner): the "commute ripple". Choosing a campus
// lights the island up neighbourhood by neighbourhood, in order of their median commute, over
// about 1.8 s; the max-commute slider then lights the ones within reach, with a live count.
// Real data (hero.json, written by the pipeline's og-image step from commute.json).
//
// - First paint is the static map (the same picture, UdeM): MapLibre and hero.json load in the
//   background, then the live map takes its place. If they fail or take too long, the static
//   picture stays and the controls step aside (only the UdeM picture would be left to show).
// - No basemap, no tiles: the island's own outlines on the page colour, so it stays fast on
//   phones. Each frame changes one number in MapLibre's global state; the map repaints only
//   when the ripple passes another neighbourhood's median.
// - Reduced motion: no ripple, the final state at once.
// - The campus and the slider are the form's campus and max commute, both ways (owner): one
//   set of values, written into the form's radios and read back from them.

import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ExpressionSpecification, GeoJSONSource, Map as MlMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { BRAND_COLOUR, PAPER_COLOUR } from "@/lib/brand";
import { BIN_UPPER_MIN, COMMUTE_COLOURS } from "@/lib/legend";
import type { Lang } from "@/lib/localized";
import type { MaxCommute } from "@/lib/search";
import { getStrings } from "@/lib/strings";

export interface RippleCampus {
  key: string;
  label: string;
  /** The campus's buildings, [lon, lat]. */
  pins: [number, number][];
  /** Every neighbourhood's median to this campus, for the count (no residents or no data
   * left out). */
  medians: number[];
}

const RIPPLE_MS = 1800; // owner
const LOAD_TIMEOUT_MS = 8000; // past this, the static picture stays
const LIT_OPACITY = 0.8;
const DIM_OPACITY = 0.14;
/** The island, with a little sea around it (matches the static picture's framing). */
const ISLAND: [[number, number], [number, number]] = [
  [-73.98, 45.405],
  [-73.475, 45.705],
];

type Phase = "loading" | "live" | "static";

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
  /** The static picture (first paint and fallback). */
  children: ReactNode;
}) {
  const s = getStrings(lang);
  const t = s.home.ripple;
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
  const chosen = byKey.get(campus) ?? campuses[0];
  const count = chosen.medians.filter((m) => m <= max + 0.5).length;
  const countText = t.count(count, max, chosen.label);

  // The map's paint rule for one campus: the map's own colour classes; opacity from the ripple's
  // minute ("t") and the slider ("max"), both in global state.
  const setRule = useCallback((map: MlMap, key: string) => {
    const m: ExpressionSpecification = ["get", `m_${key}`];
    const colour = ["step", m, COMMUTE_COLOURS[0], ...BIN_UPPER_MIN.flatMap((u, i) => [u + 0.5, COMMUTE_COLOURS[i + 1]])];
    map.setPaintProperty("fill", "fill-color", colour as ExpressionSpecification);
    map.setPaintProperty("fill", "fill-opacity", [
      "case",
      ["<", m, 0], 0, // no residents or no data: not drawn
      [">", m, ["global-state", "t"]], 0, // not reached by the ripple yet
      ["<=", m, ["+", ["global-state", "max"], 0.5]], LIT_OPACITY, // within the max: lit
      DIM_OPACITY, // over the max: dimmed
    ]);
    const pins = byKey.get(key)?.pins ?? [];
    (map.getSource("pins") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: pins.map((p) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: p } })),
    });
  }, [byKey]);

  const showClock = (minute: number | null) => {
    const el = clockRef.current;
    if (!el) return;
    el.hidden = minute === null;
    if (minute !== null) el.textContent = t.clock(Math.min(Math.max(10, Math.ceil(minute / 10) * 10), 90));
  };

  // The ripple: the minute runs from 0 to the campus's highest median (ease-out: the near
  // neighbourhoods arrive first); the map repaints only when it passes another median.
  const ripple = useCallback((key: string) => {
    const map = mapRef.current;
    if (!map) return;
    cancelAnimationFrame(raf.current);
    const medians = [...(byKey.get(key)?.medians ?? [])].sort((a, b) => a - b);
    const end = (medians.at(-1) ?? 0) + 1;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      map.setGlobalStateProperty("t", end);
      showClock(null);
      return;
    }
    let start: number | null = null; // the first frame's own timestamp
    let shown = -1;
    const step = (now: number) => {
      start ??= now;
      const k = Math.min(1, (now - start) / RIPPLE_MS);
      const minute = end * (1 - (1 - k) ** 2);
      let reached = 0;
      while (reached < medians.length && medians[reached] <= minute) reached++;
      if (reached !== shown || k === 1) {
        shown = reached;
        map.setGlobalStateProperty("t", k === 1 ? end : minute);
      }
      showClock(k === 1 ? null : minute);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    map.setGlobalStateProperty("t", 0);
    raf.current = requestAnimationFrame(step);
    // t isn't in the deps on purpose: the strings are stable per language.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byKey]);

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
          map.addLayer({ id: "fill", type: "fill", source: "q", paint: { "fill-opacity": 0 } });
          map.addLayer({
            id: "edge",
            type: "line",
            source: "q",
            paint: { "line-color": PAPER_COLOUR, "line-width": 0.6 },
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
          map.setGlobalStateProperty("max", current.current.max);
          setRule(map, current.current.campus);
          window.clearTimeout(timer);
          mapRef.current = map;
          setPhase("live");
          ripple(current.current.campus);
          // Fit the island to the box as laid out now, and again if the box changes size
          // (rotation, window resize), so the live map frames it like the static picture.
          const fit = () => {
            map?.resize();
            map?.fitBounds(ISLAND, { padding: 4, animate: false });
          };
          fit();
          ro = new ResizeObserver(fit);
          ro.observe(container.current!);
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
  }, [ripple, setRule]);

  // The form's campus and max commute, both ways.
  const form = () => document.getElementById(formId) as HTMLFormElement | null;
  const writeForm = (name: string, value: string) => {
    const field = form()?.elements.namedItem(name);
    if (field instanceof RadioNodeList) field.value = value;
  };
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
    const f = form();
    if (!f) return;
    const onChange = (e: Event) => {
      const el = e.target as HTMLInputElement;
      const m = maxOptions.find((o) => String(o) === el.value);
      if (el.name === "max" && m !== undefined) setMax(m);
      if (el.name === "campus" && byKey.has(el.value) && el.value !== current.current.campus) chooseCampus(el.value);
    };
    f.addEventListener("change", onChange);
    return () => f.removeEventListener("change", onChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byKey, chooseCampus, maxOptions]);
  useEffect(() => {
    mapRef.current?.setGlobalStateProperty("max", max);
  }, [max]);

  const index = Math.max(0, maxOptions.indexOf(max));
  const live = phase !== "static";
  return (
    <section aria-label={t.campusLabel} className="mt-5">
      {live && (
        <div role="group" aria-label={t.campusLabel} className="grid grid-cols-3 gap-2">
          {campuses.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={c.key === campus}
              onClick={() => {
                writeForm("campus", c.key);
                if (c.key !== campus) chooseCampus(c.key);
              }}
              className="min-h-12 rounded-control border border-control bg-surface px-2 leading-tight transition-colors duration-150 ease-out hover:bg-hover aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-semibold aria-pressed:text-white"
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className={`relative aspect-[9/5] overflow-hidden rounded-control border border-line bg-paper ${live ? "mt-3" : ""}`}>
        {/* The static picture: first paint, and the fallback. Shown while loading only if it
            is the chosen campus's. */}
        <div className={phase === "live" || (phase === "loading" && campus !== staticCampus) ? "invisible" : ""}>
          {children}
        </div>
        {phase === "loading" && campus !== staticCampus && (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-ink-muted">{s.map.loadingMap}</p>
        )}
        <div
          ref={container}
          role="img"
          aria-label={countText}
          className={`absolute inset-0 transition-opacity duration-200 ease-out ${phase === "live" ? "opacity-100" : "opacity-0"}`}
        />
        <span
          ref={clockRef}
          hidden
          aria-hidden="true"
          className="absolute top-2 left-2 rounded-md border border-line bg-surface/90 px-2 text-sm font-semibold tabular-nums"
        />
      </div>
      {live ? (
        <div className="mt-3">
          <label htmlFor="ripple-max" className="flex justify-between font-semibold">
            <span>{s.form.maxCommute.legend}</span>
            <output htmlFor="ripple-max" className="tabular-nums">
              {s.form.maxCommute.option(max)}
            </output>
          </label>
          <input
            id="ripple-max"
            type="range"
            min={0}
            max={maxOptions.length - 1}
            step={1}
            value={index}
            aria-valuetext={s.form.maxCommute.option(max)}
            onChange={(e) => {
              const m = maxOptions[Number(e.target.value)];
              setMax(m);
              writeForm("max", String(m));
            }}
            className="h-11 w-full accent-ink"
          />
          <div aria-hidden="true" className="-mt-1 flex justify-between text-xs text-ink-muted tabular-nums">
            {maxOptions.map((m) => (
              <span key={m}>{m}</span>
            ))}
          </div>
          <p className="mt-2" aria-live="polite">
            {countText}
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            {t.legend(BIN_UPPER_MIN[0], BIN_UPPER_MIN.at(-1)!)} {t.note(day, departure.start, departure.end)}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-sm text-ink-muted">
          {s.home.heroCaption(byKey.get(staticCampus)?.label ?? staticCampus, BIN_UPPER_MIN[0], BIN_UPPER_MIN.at(-1)!)}
        </p>
      )}
      <p className="mt-1 text-xs text-ink-muted">{s.map.attribution(false)}</p>
    </section>
  );
}
