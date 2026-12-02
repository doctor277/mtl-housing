// M6a.2 options, shown on the real production pages without building anything: paste this
// function into the browser (Playwright browser_evaluate) on / or /en, with OPTION set to "A"
// or "B". It only changes the page in the browser: the wordmark, the accent's single top rule,
// and the hero map under the intro. Nothing here is committed to the app.
(OPTION) => {
  const options = {
    // A: warm brick red (owner's suggestion). 6.3:1 on paper; never used in the map, legend
    // or cards (it sits near the commute scale's dark red).
    A: {
      accent: "#a23b2a",
      wordmark: (c) =>
        `<span style="font-weight:600;letter-spacing:-0.01em">Habiter</span>` +
        `<span style="font-weight:800;letter-spacing:0.06em;color:${c};margin-left:0.32em">MTL</span>`,
    },
    // B: plum. 9.0:1 on paper; no map colour is purple, so it can't be read as data.
    B: {
      accent: "#6b2d72",
      wordmark: (c) =>
        `<span style="font-weight:700;letter-spacing:-0.01em">Habiter</span>` +
        `<span style="display:inline-block;margin-left:0.4em;padding:0.12em 0.42em 0.1em;` +
        `border-radius:4px;background:${c};color:#fff;font-size:0.78em;font-weight:700;` +
        `letter-spacing:0.08em;line-height:1.25;vertical-align:0.08em">MTL</span>`,
    },
  };
  const o = options[OPTION];
  const fr = document.documentElement.lang.startsWith("fr");

  // 1. Wordmark (the header's home link) and the accent's one structural use: a 3 px top rule.
  const header = document.querySelector("header");
  const home = header.querySelector("a");
  home.innerHTML = o.wordmark(o.accent);
  header.style.borderTop = `3px solid ${o.accent}`;

  // 2. Hero map: the link-preview image (real UdeM commute medians), cropped to the island.
  const intro = document.querySelector("main h1 + p");
  if (intro && !document.getElementById("hero-map")) {
    const img = document.querySelector('meta[property="og:image"]').content.replace(/^https?:\/\/[^/]+/, "");
    const fig = document.createElement("figure");
    fig.id = "hero-map";
    fig.style.cssText = "margin:1.25rem 0 0";
    fig.innerHTML =
      `<div style="height:196px;overflow:hidden;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc">` +
      `<img src="${img}" alt="" style="width:122%;max-width:none;margin:-14px 0 0 -11%;display:block"></div>` +
      `<figcaption style="margin-top:0.5rem;font-size:0.875rem;line-height:1.35rem;color:#475569">` +
      (fr
        ? "Trajet typique en transport collectif vers l’UdeM, un matin de semaine : vert, moins de 20 min; rouge, plus de 90 min."
        : "Typical weekday-morning transit commute to UdeM: green, under 20 min; red, over 90 min.") +
      `</figcaption>`;
    intro.after(fig);
  }
  window.scrollTo(0, 0);
  return OPTION;
};
