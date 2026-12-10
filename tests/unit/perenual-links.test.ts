/**
 * 005 T003 — public Perenual species-page URL derivation
 * (contracts/perenual-images.md §3). Pure function, no credential, no API
 * route: only the confirmed external species ID reaches the address.
 */
import { describe, expect, it } from "vitest";
import { perenualSpeciesPageUrl } from "../../src/services/perenual-links";

const BASE = "https://perenual.com/plant-species-database-search-finder/species";

describe("perenualSpeciesPageUrl", () => {
  it("derives the exact public species page for a positive integer", () => {
    expect(perenualSpeciesPageUrl(1)).toBe(`${BASE}/1`);
    expect(perenualSpeciesPageUrl(2963)).toBe(`${BASE}/2963`);
    expect(perenualSpeciesPageUrl(Number.MAX_SAFE_INTEGER)).toBe(
      `${BASE}/${Number.MAX_SAFE_INTEGER}`,
    );
  });

  it("returns undefined for zero, negatives, and non-integers", () => {
    for (const value of [0, -1, -2963, 1.5, 0.1]) {
      expect(perenualSpeciesPageUrl(value), String(value)).toBeUndefined();
    }
  });

  it("returns undefined for non-numbers and unsafe integers", () => {
    for (const value of [
      "2963",
      "",
      null,
      undefined,
      NaN,
      Infinity,
      -Infinity,
      Number.MAX_SAFE_INTEGER + 1,
      true,
      {},
      [],
    ]) {
      expect(perenualSpeciesPageUrl(value), String(value)).toBeUndefined();
    }
  });

  it("never contains a credential, a query key, or an API path", () => {
    const url = perenualSpeciesPageUrl(2963)!;
    expect(url).not.toContain("key=");
    expect(url).not.toContain("?");
    expect(url).not.toContain("/api/");
    expect(url).not.toContain("@");
    expect(url.startsWith("https://")).toBe(true);
  });
});
