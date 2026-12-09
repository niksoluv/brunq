/**
 * Species name search (contracts/domain-api.md §7, FR-001).
 * Ranking: common/alias starts-with > botanical starts-with > substring.
 * Pure — no I/O; tested first in tests/unit/search.test.ts.
 */
export interface SpeciesRef {
  id: string;
  commonName: string;
  botanicalName: string;
  aliases: string[];
}

export type MatchType = "common_alias" | "botanical" | "substring";

export interface SpeciesMatch {
  species: SpeciesRef;
  matchType: MatchType;
}

const RANK: Record<MatchType, number> = {
  common_alias: 0,
  botanical: 1,
  substring: 2,
};

export function normalizeQuery(q: string): string {
  return q
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .replace(/\s+/g, " ");
}

export function searchSpecies(
  species: SpeciesRef[],
  query: string,
): SpeciesMatch[] {
  const q = normalizeQuery(query);
  if (q.length === 0) return [];

  const results: SpeciesMatch[] = [];
  for (const candidate of species) {
    const common = normalizeQuery(candidate.commonName);
    const botanical = normalizeQuery(candidate.botanicalName);
    const aliases = candidate.aliases.map(normalizeQuery);

    let matchType: MatchType | null = null;
    if (common.startsWith(q) || aliases.some((a) => a.startsWith(q))) {
      matchType = "common_alias";
    } else if (botanical.startsWith(q)) {
      matchType = "botanical";
    } else if (
      common.includes(q) ||
      aliases.some((a) => a.includes(q)) ||
      botanical.includes(q)
    ) {
      matchType = "substring";
    }
    if (matchType !== null) {
      results.push({ species: candidate, matchType });
    }
  }

  // Deterministic: rank, then alphabetical common name, then id.
  return results.sort(
    (a, b) =>
      RANK[a.matchType] - RANK[b.matchType] ||
      a.species.commonName.localeCompare(b.species.commonName) ||
      a.species.id.localeCompare(b.species.id),
  );
}

/** Adapts a seed/catalog row (broader fields) to the search input shape. */
export function toSpeciesRef(row: {
  id: string;
  commonName: string;
  botanicalName: string;
  aliases?: string[];
}): SpeciesRef {
  return {
    id: row.id,
    commonName: row.commonName,
    botanicalName: row.botanicalName,
    aliases: row.aliases ?? [],
  };
}
