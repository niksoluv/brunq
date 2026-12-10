/**
 * Dexie database schema (contracts/storage-schema.md).
 * All access goes through ./repositories.ts — components never import this.
 */
import { Dexie, type Table } from "dexie";

export type ActivityType =
  | "watering"
  | "fertilizing"
  | "repotting"
  | "humidity";

/**
 * Validated external species identity returned by the provider
 * (data-model.md §2). Contains no credential and no raw provider response.
 */
export interface ExternalSpeciesSummary {
  /** Positive integer Perenual species ID. */
  id: number;
  /** Non-empty provider common name. */
  commonName: string;
  /** Validated name array; at least one value for botanical matching. */
  scientificNames: string[];
  /** Other names; default [] when the provider returns null/absent. */
  otherNames: string[];
}

/** data-model.md §2 PerenualMatch.state — controls whether content may be fetched. */
export type PerenualMatchState = "matched" | "needsSelection" | "none";

/** data-model.md §2 PerenualMatch.matchedBy. */
export type PerenualMatchedBy = "botanical" | "user" | "external";

/**
 * Provider lookup state for one local species (data-model.md §2).
 * `selectedId` is required for "matched" and forbidden for other states;
 * `candidates` is a non-empty array for "needsSelection" and empty otherwise.
 */
export interface PerenualMatch {
  state: PerenualMatchState;
  selectedId?: number;
  candidates: ExternalSpeciesSummary[];
  matchedBy?: PerenualMatchedBy;
  /** ISO datetime of the latest match lookup/selection. */
  checkedAt: string;
}

/** Catalog row: read-only at runtime, seeded from src/data/seed/species.json. */
export interface SpeciesRow {
  id: string;
  commonName: string;
  botanicalName: string;
  aliases: string[];
  family?: string;
  careBaseline: {
    /** int 1–120, required */
    wateringIntervalDays: number;
    /** int 7–365 */
    fertilizingIntervalDays?: number;
    /** int 180–730 */
    repottingIntervalDays?: number;
    /** "none" | "occasionalMist" | "pebble_tray" */
    humidityCare?: "none" | "occasionalMist" | "pebble_tray";
    /** "low" | "medium" | "bright" | "brightDirect" */
    lightLevel?: "low" | "medium" | "bright" | "brightDirect";
    lightNote?: string;
    temperatureMinC?: number;
    temperatureMaxC?: number;
    waterNote?: string;
  };
  sourceNote: string;
  /** data-model.md §2 — missing/"bundled" for seed rows; "perenual" for an
   *  external-only species added by the user. Non-indexed, optional for
   *  backward compatibility with pre-existing rows (no migration). */
  catalogOrigin?: "bundled" | "perenual";
  /** data-model.md §2 — source of `careBaseline`; missing means bundled.
   *  Existing plant schedules never read changes to it retroactively. */
  baselineOrigin?: "bundled" | "perenual" | "generic";
  /** data-model.md §2 — provider lookup state for this local species. */
  perenual?: PerenualMatch;
}

/** One recurring care activity stored on the plant (data-model.md). */
export interface PlantActivityRow {
  type: ActivityType;
  intervalDays: number;
  lastCompletedAt: string | null;
  nextDueAt: string;
}

export interface PlantRow {
  id: string;
  /** null = species unknown → generic plan, labeled as such everywhere shown */
  speciesId: string | null;
  /** optional; ≤ 60 chars (data-model.md → Plant.displayName) */
  displayName?: string;
  /** optional free text; ≤ 60 chars (data-model.md → Plant.location) */
  location?: string;
  /** ISO date "YYYY-MM-DD" */
  addedAt: string;
  activities: PlantActivityRow[];
}

/** Completed care. Appended by completion; editable/deletable only through
 *  the explicit history corrections added in the 004 follow-up. */
export interface CareLogRow {
  id: string;
  plantId: string;
  type: ActivityType;
  completedAt: string;
  /** optional; ≤ 500 chars (data-model.md → CareLogEntry.note) */
  note?: string;
}

/**
 * Normalized provider image (005 data-model.md §PerenualImage): only the two
 * sizes the UI renders plus optional license metadata. The object exists only
 * when at least one usable `https:` image URL was found; raw provider image
 * objects are never persisted.
 */
export interface PerenualImage {
  /** Hero size: regular → medium → small → original → thumbnail. */
  url: string;
  /** List size: thumbnail → small → regular → medium → original. */
  thumbnailUrl: string;
  /** Trimmed non-empty provider `license_name`; absent when missing/blank. */
  licenseName?: string;
  /** Credential-free `https:` provider `license_url`; absent when invalid. */
  licenseUrl?: string;
}

/**
 * Validated Perenual species details ready for display (data-model.md §3).
 * Remote HTML fields are ignored; raw provider responses are never persisted.
 * `wateringIntervalDays` exists only for a structured watering benchmark
 * with unit "days" and one integer value 1–120.
 */
export interface PerenualSpeciesDetails {
  externalId: number;
  commonName: string;
  scientificNames: string[];
  /** Optional plain-text display fields — absent when the provider omits
   *  them (mapped from null/empty values). */
  description?: string;
  family?: string;
  origin?: string[];
  type?: string;
  cycle?: string;
  watering?: string;
  sunlight?: string[];
  careLevel?: string;
  /** Exact integer 1–120; ranges/prose/other units produce no interval. */
  wateringIntervalDays?: number;
  /** Optional normalized provider image (005); absent means "no image" and
   *  never invalidates the rest of the details. */
  image?: PerenualImage;
}

/**
 * One validated care-guide section (data-model.md §3): plain text only,
 * never a schedule interval.
 */
export interface CareGuideSection {
  /** Provider section identifier. */
  id: string;
  /** Non-empty provider section type, preserved as plain text. */
  type: string;
  /** Non-empty plain-text guidance. */
  description: string;
}

/** Cached care-information payload. Bundled rows keep the legacy fields
 *  (`watering`, `light`, `temperature`, `tips`); Perenual snapshots use the
 *  additive optional fields below — optional at the storage-type level only
 *  for backward compatibility (data-model.md §3). */
export interface CareInfoPayload {
  watering?: string;
  light?: string;
  temperature?: string;
  tips: string[];
  /** Required for a successful Perenual snapshot; absent on bundled rows. */
  speciesDetails?: PerenualSpeciesDetails;
  /** Required array for a successful Perenual snapshot; [] means the
   *  provider has no guide for the species. */
  careGuides?: CareGuideSection[];
}

/** Cached externally sourced care info, attributed and timestamped. */
export interface CareInfoRow {
  /** `${speciesId}::${sourceId}` (data-model.md → CareInfoCache.id) */
  id: string;
  speciesId: string;
  /** "bundled" | "perenual" | "openfarm" (data-model.md → CareInfoCache.sourceId) */
  sourceId: "bundled" | "perenual" | "openfarm";
  sourceName: string;
  sourceUrl: string;
  /** ISO datetime — staleness display (data-model.md → CareInfoCache.fetchedAt) */
  fetchedAt: string;
  externalSpeciesId?: number;
  /** data-model.md §3 — required when sourceId is "perenual": must equal
   *  the species' selected Perenual ID so display follows a changed match.
   *  Bundled rows never set it. */
  payload: CareInfoPayload;
}

/** Persistent Enrichment Connection Preference outcomes (data-model.md §1).
 *  Transient UI statuses (validating/offline/timeout/network/service/…)
 *  are deliberately not persisted. */
export type EnrichmentStatus = "connected" | "invalid" | "forbidden" | "quota";

/** Single settings document; enrichmentApiKey never leaves this store (FR-003). */
export interface SettingsRow {
  id: string;
  /** default false; opt-in only (FR-016) */
  notificationsEnabled: boolean;
  /** Personal Perenual credential (data-model.md §1, existing field):
   *  device-local, never displayed unmasked, exported, logged, or copied. */
  enrichmentApiKey?: string;
  /** data-model.md §1 — default false; missing value reads as disabled.
   *  May be true only with a configured credential that passed validation. */
  enrichmentEnabled?: boolean;
  /** data-model.md §1 — latest persistent blocking/connection outcome.
   *  Absent before validation or after credential removal. */
  enrichmentStatus?: EnrichmentStatus;
  /** data-model.md §1 — ISO datetime for enrichmentStatus; no message,
   *  URL, or credential is attached. */
  enrichmentStatusAt?: string;
}

export const db = new Dexie("brunq-plant-care") as Dexie & {
  species: Table<SpeciesRow, string>;
  plants: Table<PlantRow, string>;
  careLog: Table<CareLogRow, string>;
  careInfo: Table<CareInfoRow, string>;
  settings: Table<SettingsRow, string>;
};

db.version(1).stores({
  species: "id, botanicalName",
  plants: "id, speciesId",
  careLog: "id, [plantId+completedAt], activityType",
  careInfo: "id, speciesId, fetchedAt",
  settings: "id",
});
