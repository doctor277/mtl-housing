// The wordmark (M6a.2, owner: option B in docs/design-options/m6a-2/OPTIONS.md): "Habiter" in
// bold ink, "MTL" in white caps on a small plum tag. One name in both languages, read as
// "Habiter MTL" (the tag is real text). Plum is the brand colour only (globals.css).
export const WORDMARK = { first: "Habiter", tag: "MTL" } as const;

export default function Wordmark() {
  return (
    <span className="inline-flex items-center gap-[0.4em] font-bold tracking-tight">
      {WORDMARK.first}
      {/* A space for copy-paste and screen readers that ignore the gap. */}
      <span className="sr-only"> </span>
      <span className="rounded-[4px] bg-brand px-[0.42em] pt-[0.12em] pb-[0.1em] text-[0.78em] leading-tight tracking-[0.08em] text-white">
        {WORDMARK.tag}
      </span>
    </span>
  );
}
