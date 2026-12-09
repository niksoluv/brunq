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

/** Completed care — insert-only, never updated (data-model.md). */
export interface CareLogRow {
  id: string;
  plantId: string;
  type: ActivityType;
  completedAt: string;
  /** optional; ≤ 500 chars (data-model.md → CareLogEntry.note) */
  note?: string;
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
  payload: {
    watering?: string;
    light?: string;
    temperature?: string;
    tips: string[];
  };
}

/** Single settings document; enrichmentApiKey never leaves this store. */
export interface SettingsRow {
  id: string;
  /** default false; opt-in only (FR-016) */
  notificationsEnabled: boolean;
  enrichmentApiKey?: string;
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
