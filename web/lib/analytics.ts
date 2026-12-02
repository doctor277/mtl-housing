// Vercel Web Analytics (owner, M6a; M6c.1): only the path is sent. A search lives in the query
// string (campus, size, budget, max commute) and a card in the fragment, so both are stripped
// before an event leaves the browser: Vercel counts /resultats, never what was searched.

/** The event's URL without its query string and fragment. */
export function pathOnly<E extends { url: string }>(event: E): E {
  const url = new URL(event.url);
  url.search = "";
  url.hash = "";
  return { ...event, url: url.toString() };
}
