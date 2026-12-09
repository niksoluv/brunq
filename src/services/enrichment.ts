/**
 * Care information enrichment (US3 / FR-008..010, research §R4).
 * The bundled catalog is authoritative and needs no network; a cached,
 * attributed CareInfoRow backs the UI. Free remote adapters (Perenual,
 * OpenFarm) plug in behind the CareInfoPort seam later.
 */
import {
  careInfoRepository,
  type CareInfoRow,
  type SpeciesRow,
} from "../data/repositories";

export interface CareInfoPayload {
  watering?: string;
  light?: string;
  temperature?: string;
  tips: string[];
}

export interface CareInfoResult {
  speciesId: string;
  sourceId: CareInfoRow["sourceId"];
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
  payload: CareInfoPayload;
}

export interface CareInfoPort {
  bySpecies(species: SpeciesRow): Promise<CareInfoResult | null>;
}

const BUNDLED_SOURCE: Pick<CareInfoResult, "sourceId" | "sourceName" | "sourceUrl"> = {
  sourceId: "bundled",
  sourceName: "brunq bundled catalog",
  sourceUrl: "app://bundled-catalog",
};

const LIGHT_SENTENCE: Record<NonNullable<SpeciesRow["careBaseline"]["lightLevel"]>, string> = {
  low: "Tolerates lower light conditions.",
  medium: "Moderate, indirect light.",
  bright: "Bright, indirect light.",
  brightDirect: "Bright place with some direct sun.",
};

/** Derives attributed species info purely from the bundled baseline (FR-008). */
export async function bundledCareInfo(
  species: SpeciesRow,
): Promise<CareInfoResult | null> {
  const baseline = species.careBaseline;
    const light =
      baseline.lightNote ??
      (baseline.lightLevel !== undefined
        ? LIGHT_SENTENCE[baseline.lightLevel]
        : undefined);
    const temperature =
      baseline.temperatureMinC !== undefined && baseline.temperatureMaxC !== undefined
        ? `${baseline.temperatureMinC}–${baseline.temperatureMaxC} °C`
        : undefined;
    const tips = [
      baseline.waterNote,
      "Check the soil with your finger before the next watering — the app's schedule stays adjustable per plant.",
    ].filter((tip): tip is string => typeof tip === "string");
    if (light === undefined && temperature === undefined && tips.length === 0) {
      return null;
    }
    return {
      speciesId: species.id,
      ...BUNDLED_SOURCE,
      fetchedAt: new Date().toISOString(),
      payload: {
        watering: baseline.waterNote ?? `Water roughly every ${baseline.wateringIntervalDays} days.`,
        ...(light !== undefined ? { light } : {}),
        ...(temperature !== undefined ? { temperature } : {}),
        tips,
      },
    };
}

/**
 * Cache-first read (FR-010): serves the newest cached row when present;
 * otherwise builds from the bundled adapter and stores it. Never throws on
 * cache faults alone — failures bubble visibly from the repository call.
 */
export async function getCareInfo(species: SpeciesRow): Promise<CareInfoRow> {
  const cached = await careInfoRepository.bySpecies(species.id);
  const newest = [...cached].sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))[0];
  if (newest !== undefined) return newest;

  const derived = await bundledCareInfo(species);
  if (derived === null) {
    throw new Error(`No care information available for ${species.id}`);
  }
  const row: CareInfoRow = {
    id: `${species.id}::${derived.sourceId}`,
    speciesId: species.id,
    sourceId: derived.sourceId,
    sourceName: derived.sourceName,
    sourceUrl: derived.sourceUrl,
    fetchedAt: derived.fetchedAt,
    payload: derived.payload,
  };
  await careInfoRepository.upsert(row);
  return row;
}
