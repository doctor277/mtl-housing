// "How to check a listing" (M6c.3, owner): only official sources, each page in both languages.
// Read on 2026-12-03; the page says what each link says, nothing more (owner's M6c.3 answers:
// no claim about the lease form's services table, the SPVM instead of the Canadian Anti-Fraud
// Centre, which has no rental page).
import type { Lang } from "./localized";

export type ListingLinkId = "stmPlanner" | "talLease" | "talRent" | "talNewLessee" | "spvmFraud";

/** Each linked page, in English and French, as its publisher's language switch gives it. */
export const LISTING_LINKS: Record<ListingLinkId, Record<Lang, string>> = {
  // STM "Plan a trip": a departure or an arrival time, and options for the REM and exo trains.
  stmPlanner: {
    en: "https://www.stm.info/en/schedules-and-routes/plan-a-route",
    fr: "https://www.stm.info/horaires-et-trajets/planifier-un-trajet",
  },
  // TAL "What is a lease?": the Tribunal's lease form is mandatory.
  talLease: {
    en: "https://www.tal.gouv.qc.ca/en/signing-a-lease/what-is-a-lease",
    fr: "https://www.tal.gouv.qc.ca/fr/signature-d-un-bail/qu-est-ce-qu-un-bail",
  },
  // TAL "Paying the rent": only the first month in advance; no deposit, keys included.
  talRent: {
    en: "https://www.tal.gouv.qc.ca/en/being-a-lessee/paying-the-rent",
    fr: "https://www.tal.gouv.qc.ca/fr/etre-locataire/paiement-du-loyer",
  },
  // TAL "Notice to a new lessee": the lowest rent of the last 12 months (section G); 10 days,
  // or two months.
  talNewLessee: {
    en: "https://www.tal.gouv.qc.ca/en/signing-a-lease/notice-to-a-new-lessee",
    fr: "https://www.tal.gouv.qc.ca/fr/signature-d-un-bail/avis-au-nouveau-locataire",
  },
  // SPVM "Fraud - Apartment rental": fake ads, the e-transfer before the visit, what to check.
  spvmFraud: {
    en: "https://spvm.qc.ca/en/Fiches/Details/Fraud--Apartment-rental-",
    fr: "https://spvm.qc.ca/fr/Fiches/Details/Fraude--Location-dun-logement",
  },
};

/** The official publishers' sites the page may link to. */
export const OFFICIAL_HOSTS = ["www.stm.info", "www.tal.gouv.qc.ca", "spvm.qc.ca"] as const;
