/**
 * Public Perenual species-page URL derivation (005
 * contracts/perenual-images.md §3, research §R5).
 *
 * The provider's v2 details response documents no page-link field, so the
 * destination is composed from the confirmed external species identity. It
 * is a public page only: no credential, no query key, and never an
 * authenticated API route.
 */

const SPECIES_PAGE_BASE =
  "https://perenual.com/plant-species-database-search-finder/species";

/**
 * Returns the public Perenual species page for a positive safe integer
 * external ID, or undefined for anything else (zero, negatives, fractions,
 * non-numbers, unsafe integers). Pure: no I/O, no credential.
 */
export function perenualSpeciesPageUrl(externalId: unknown): string | undefined {
  if (typeof externalId !== "number") return undefined;
  if (!Number.isSafeInteger(externalId)) return undefined;
  if (externalId < 1) return undefined;
  return `${SPECIES_PAGE_BASE}/${externalId}`;
}
