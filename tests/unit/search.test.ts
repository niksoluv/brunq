import { describe, expect, it } from "vitest";
import {
  searchSpecies,
  type SpeciesRef,
} from "../../src/domain/search";

const catalog: SpeciesRef[] = [
  {
    id: "monstera-deliciosa",
    commonName: "Monstera",
    botanicalName: "Monstera deliciosa",
    aliases: ["swiss cheese plant"],
  },
  {
    id: "dracaena-marginata",
    commonName: "Dragon Tree",
    botanicalName: "Dracaena marginata",
    aliases: ["madagascar dragon tree"],
  },
  {
    id: "monstera-adansonii",
    commonName: "Swiss Cheese Vine",
    botanicalName: "Monstera adansonii",
    aliases: ["five holes plant"],
  },
  {
    id: "cafe-palm",
    commonName: "Café Palm",
    botanicalName: "Pseudophoenix ledinana",
    aliases: [],
  },
];

describe("searchSpecies (domain contract §7)", () => {
  it("ranks common name starts-with above botanical starts-with", () => {
    const results = searchSpecies(catalog, "mon");
    const ids = results.map((r) => r.species.id);
    expect(ids[0]).toBe("monstera-deliciosa"); // common starts-with
    expect(ids).toContain("monstera-adansonii"); // botanical starts-with
    expect(results.find((r) => r.species.id === "monstera-deliciosa")!.matchType)
      .toBe("common_alias");
    expect(results.find((r) => r.species.id === "monstera-adansonii")!.matchType)
      .toBe("botanical");
  });

  it("matches aliases at starts-with rank with alphabetical tie-break", () => {
    const results = searchSpecies(catalog, "swiss");
    const ids = results.map((r) => r.species.id);
    // both rank common_alias; alphabetical commonName: "Monstera" < "Swiss Cheese Vine"
    expect(ids[0]).toBe("monstera-deliciosa");
    expect(ids).toContain("monstera-adansonii");
  });

  it("matches substrings of common, alias and botanical names at lowest rank", () => {
    const results = searchSpecies(catalog, "cheese");
    expect(results.every((r) => r.matchType === "substring")).toBe(true);
    const ids = results.map((r) => r.species.id);
    expect(ids).toContain("monstera-deliciosa");
    expect(ids).toContain("monstera-adansonii");
    expect(ids).not.toContain("dracaena-marginata");
  });

  it("matches a full botanical name", () => {
    const results = searchSpecies(catalog, "monstera deliciosa");
    expect(results[0]!.species.id).toBe("monstera-deliciosa");
  });

  it("is case-insensitive", () => {
    expect(searchSpecies(catalog, "MONSTER").length).toBeGreaterThan(0);
  });

  it("strips diacritics when matching", () => {
    const results = searchSpecies(catalog, "cafe");
    expect(results.map((r) => r.species.id)).toEqual(["cafe-palm"]);
  });

  it("collapses whitespace in the query", () => {
    expect(searchSpecies(catalog, "  monstera   deliciosa ")[0]!.species.id).toBe(
      "monstera-deliciosa",
    );
  });

  it("returns nothing for an empty query", () => {
    expect(searchSpecies(catalog, "")).toEqual([]);
    expect(searchSpecies(catalog, "   ")).toEqual([]);
  });

  it("returns nothing when nothing matches", () => {
    expect(searchSpecies(catalog, "zzzz")).toEqual([]);
  });

  it("never returns duplicates for multi-field matches", () => {
    const results = searchSpecies(catalog, "monstera");
    const ids = results.map((r) => r.species.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
