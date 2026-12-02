// The first screen's search form: a GET form to the results page in the same language
// (/resultats or /en/results; it submits without JavaScript, though the results page needs
// it; next/form adds client-side navigation). Choices are native radio buttons drawn as
// buttons. On the first screen nothing is preselected (the commute ripple fills in campus and
// max commute only once the user touches it, M6a.2); on the results page it starts from the
// current search.
import Form from "next/form";
import type { Lang } from "@/lib/localized";
import { PATHS } from "@/lib/routes";
import { BUDGET_EXAMPLE, FASTEST_BUILDING, MAX_COMMUTE_MIN, SEARCH_SIZES, type Search } from "@/lib/search";
import type { SortKey } from "@/lib/shortlist";
import { getStrings } from "@/lib/strings";

interface Option {
  value: string;
  label: string;
}

/** A required single choice: a fieldset of radios drawn as 48 px buttons. */
function Choice({
  name,
  legend,
  hint,
  options,
  columns,
  checked,
}: {
  name: string;
  legend: string;
  hint?: string;
  options: Option[];
  columns: string;
  checked?: string;
}) {
  const hintId = hint ? `${name}-hint` : undefined;
  return (
    <fieldset aria-describedby={hintId}>
      <legend className="font-semibold">{legend}</legend>
      {hint && (
        <p id={hintId} className="mt-1 text-sm text-ink-muted">
          {hint}
        </p>
      )}
      <div className={`mt-3 grid gap-2 ${columns}`}>
        {options.map((o) => (
          <label key={o.value} className="relative">
            <input
              type="radio"
              name={name}
              value={o.value}
              defaultChecked={o.value === checked}
              required
              className="peer sr-only"
            />
            <span className="flex min-h-12 cursor-pointer items-center justify-center rounded-control border border-control bg-surface px-2 text-center leading-tight text-balance transition-colors duration-150 ease-out select-none peer-checked:border-ink peer-checked:bg-ink peer-checked:font-semibold peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-focus hover:bg-hover active:bg-hover peer-checked:hover:bg-ink-hover peer-checked:active:bg-ink-hover">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function SearchForm({
  lang,
  campuses,
  departure,
  initial,
  sort = "commute",
  submitLabel,
  className = "mt-8",
  id,
  roomNote,
  udemBuildings,
}: {
  lang: Lang;
  campuses: Option[];
  departure: { start: string; end: string };
  initial?: Search;
  /** Kept when the search changes from the results page. */
  sort?: SortKey;
  submitLabel?: string;
  className?: string;
  /** For the first screen's commute ripple, which keeps its campus and max commute in step
   * with this form's radios (M6a.2). */
  id?: string;
  /** The Greater Montréal room benchmark (strings form.size.roomNote), shown before the budget
   * once "Room" is picked (M6c.1). */
  roomNote: string;
  /** UdeM's buildings (M6c.2), results' "Change search" only: never on the first screen
   * (owner). Shown while UdeM is picked. */
  udemBuildings?: { legend: string; options: Option[] };
}) {
  const s = getStrings(lang);
  const t = s.form;
  return (
    <Form id={id} action={PATHS[lang].results} className={`group/form flex flex-col gap-8 ${className}`}>
      {sort !== "commute" && <input type="hidden" name="sort" value={sort} />}
      <Choice
        name="campus"
        legend={t.campus.legend}
        options={campuses}
        columns="grid-cols-3"
        checked={initial?.campus}
      />
      {/* CSS only (:has), like the room note: shown while UdeM is picked. Hidden, it still sends
          building=…, which the results ignore for a campus without that building. */}
      {udemBuildings && (
        <div className="hidden group-has-[input[name=campus][value=udem]:checked]/form:block">
          <Choice
            name="building"
            legend={udemBuildings.legend}
            hint={t.building.hint}
            options={[{ value: FASTEST_BUILDING, label: t.building.fastest }, ...udemBuildings.options]}
            columns="grid-cols-3"
            checked={initial?.building ?? FASTEST_BUILDING}
          />
        </div>
      )}
      <Choice
        name="size"
        legend={t.size.legend}
        hint={t.size.hint}
        options={SEARCH_SIZES.map((s) => ({ value: s, label: t.size.labels[s] }))}
        columns="grid-cols-4"
        checked={initial?.size}
      />
      {/* CSS only (:has), so it works without JavaScript too. Rooms have no neighbourhood
          estimate, so the budget can't filter them: this says so before the budget field. */}
      <p className="-mt-4 hidden max-w-prose text-sm group-has-[input[name=size][value=room]:checked]/form:block">
        {roomNote}
      </p>
      <div>
        <label htmlFor="budget" className="font-semibold">
          {t.budget.label} <span className="font-normal text-ink-muted">({t.budget.optional})</span>
        </label>
        <p id="budget-hint" className="mt-1 text-sm text-ink-muted">
          {t.budget.hint(s.format.dollars(BUDGET_EXAMPLE))}
        </p>
        {/* "$1,500" in English, "1 500 $" in French: the sign goes where the language puts it. */}
        <div className="mt-3 flex h-12 w-44 items-center rounded-control border border-control bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
          {t.budget.currencyFirst && (
            <span aria-hidden="true" className="pl-3 text-ink-muted">
              {t.budget.currency}
            </span>
          )}
          <input
            id="budget"
            name="budget"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            defaultValue={initial?.budget ?? undefined}
            aria-describedby="budget-hint"
            className="h-full w-full min-w-0 bg-transparent px-2 outline-none"
          />
          {!t.budget.currencyFirst && (
            <span aria-hidden="true" className="pr-3 text-ink-muted">
              {t.budget.currency}
            </span>
          )}
        </div>
      </div>
      <Choice
        name="max"
        legend={t.maxCommute.legend}
        hint={t.maxCommute.hint(departure.start, departure.end)}
        options={MAX_COMMUTE_MIN.map((m) => ({ value: String(m), label: t.maxCommute.option(m) }))}
        columns="grid-cols-4"
        checked={initial ? String(initial.maxCommute) : undefined}
      />
      <button
        type="submit"
        className="h-12 cursor-pointer rounded-control bg-ink px-6 font-semibold text-white transition-colors duration-150 ease-out hover:bg-ink-hover active:bg-ink-hover sm:self-start"
      >
        {submitLabel ?? s.home.submit}
      </button>
    </Form>
  );
}
