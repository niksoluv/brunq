/**
 * Typed access layer over the Dexie stores (contracts/storage-schema.md).
 * The only writes happen here; React views read via useLiveQuery.
 * Repository methods never swallow failures — Dexie errors bubble to the
 * caller and surface in the UI (constitution principle V).
 */
import seedData from "./seed/species.json";
import { db } from "./db";
import type {
  CareInfoRow,
  CareLogRow,
  PlantRow,
  SettingsRow,
  SpeciesRow,
} from "./db";
import {
  searchSpecies,
  toSpeciesRef,
  type SpeciesMatch,
} from "../domain/search";
import { completeActivity } from "../domain/schedule";
import type { ActivityType } from "./db";

/** Search result carrying the full catalog row (needed to derive the plan). */
export type CatalogMatch = Omit<SpeciesMatch, "species"> & {
  species: SpeciesRow;
};

/** Re-export so the storage contract ("all access via repositories") holds. */
export { db };
export type {
  ActivityType,
  CareInfoRow,
  CareLogRow,
  PlantActivityRow,
  PlantRow,
  SettingsRow,
  SpeciesRow,
} from "./db";

export function newId(): string {
  return crypto.randomUUID();
}

/* ------------------------------------------------------------------ */
/* species                                                             */
/* ------------------------------------------------------------------ */

export const speciesRepository = {
  async all(): Promise<SpeciesRow[]> {
    return db.species.toArray();
  },
  async get(id: string): Promise<SpeciesRow | undefined> {
    return db.species.get(id);
  },
  /** FR-001: ranking per domain contract §7; returns full catalog rows so
   *  the add-plant flow keeps careBaseline after a search selection. */
  async search(query: string): Promise<CatalogMatch[]> {
    const rows = await db.species.toArray();
    const byId = new Map(rows.map((row) => [row.id, row]));
    return searchSpecies(
      rows.map((row) => toSpeciesRef(row)),
      query,
    ).map((match) => {
      const full = byId.get(match.species.id);
      if (full === undefined) {
        throw new Error(`Search returned unknown species ${match.species.id}`);
      }
      return { ...match, species: full };
    });
  },
  async isEmpty(): Promise<boolean> {
    return (await db.species.count()) === 0;
  },
};

/** Storage contract rule 1: first-run seeding, idempotent.
 *  Single-flight promise + bulkPut: React StrictMode (dev) fires the
 *  seeding effect twice concurrently; without dedup both calls pass the
 *  emptiness check and the second insert dies on existing keys. */
let seedInFlight: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!(await speciesRepository.isEmpty())) return;
  if (seedInFlight === null) {
    seedInFlight = (async (): Promise<void> => {
      if (await speciesRepository.isEmpty()) {
        const rows = seedData as SpeciesRow[];
        if (rows.length === 0) {
          throw new Error("Seed catalog is empty — refusing to seed");
        }
        await db.species.bulkPut(rows);
      }
    })().finally(() => {
      seedInFlight = null;
    });
  }
  await seedInFlight;
}

/* ------------------------------------------------------------------ */
/* plants                                                              */
/* ------------------------------------------------------------------ */

export const plantsRepository = {
  async list(): Promise<PlantRow[]> {
    return db.plants.toArray();
  },
  async get(id: string): Promise<PlantRow | undefined> {
    return db.plants.get(id);
  },
  async add(row: PlantRow): Promise<void> {
    await db.plants.add(row);
  },
  /** Adjustments and settings only — never id/addedAt (storage rule 3). */
  async update(id: string, patch: Partial<PlantRow>): Promise<void> {
    const { id: ignored, addedAt: ignoredAdded, ...allowed } = patch;
    void ignored;
    void ignoredAdded;
    await db.plants.update(id, allowed);
  },
  /** Cascade-delete of careLog entries in one transaction (FR-015). */
  async delete(id: string): Promise<void> {
    await db.transaction("rw", db.plants, db.careLog, async () => {
      await db.careLog.where("plantId").equals(id).delete();
      await db.plants.delete(id);
    });
  },
};

/**
 * One-action completion (US2 / FR-006): updates the activity state via the
 * domain rules and appends the immutable log entry in the same transaction,
 * so plan and history can never drift apart.
 */
export async function completeCareActivity(input: {
  plant: PlantRow;
  type: ActivityType;
  completedAt: string;
  note?: string;
}): Promise<void> {
  const activity = input.plant.activities.find(
    (candidate) => candidate.type === input.type,
  );
  if (activity === undefined) {
    throw new Error(
      `Plant ${input.plant.id} has no "${input.type}" activity to complete.`,
    );
  }
  const updatedActivity = completeActivity(activity, input.completedAt);
  const activities = input.plant.activities.map((candidate) =>
    candidate.type === input.type ? updatedActivity : candidate,
  );
  await db.transaction("rw", db.plants, db.careLog, async () => {
    await db.plants.update(input.plant.id, { activities });
    await db.careLog.add({
      id: newId(),
      plantId: input.plant.id,
      type: input.type,
      completedAt: input.completedAt,
      ...(input.note !== undefined ? { note: input.note } : {}),
    });
  });
}

/* ------------------------------------------------------------------ */
/* care log — insert-only (data-model.md → CareLogEntry.immutability)  */
/* ------------------------------------------------------------------ */

export const careLogRepository = {
  async add(row: CareLogRow): Promise<void> {
    await db.careLog.add(row);
  },
  /** History for one plant, newest first (FR-012). */
  async byPlant(plantId: string): Promise<CareLogRow[]> {
    const entries = await db.careLog
      .where("[plantId+completedAt]")
      .between([plantId, ""], [plantId, "￿"])
      .toArray();
    return entries.sort(
      (a, b) =>
        b.completedAt.localeCompare(a.completedAt) || b.id.localeCompare(a.id),
    );
  },
};

/* ------------------------------------------------------------------ */
/* careInfo cache                                                      */
/* ------------------------------------------------------------------ */

export const careInfoRepository = {
  async bySpecies(speciesId: string): Promise<CareInfoRow[]> {
    return db.careInfo.where("speciesId").equals(speciesId).toArray();
  },
  async upsert(row: CareInfoRow): Promise<void> {
    await db.careInfo.put(row);
  },
  async clear(): Promise<void> {
    await db.careInfo.clear();
  },
};

/* ------------------------------------------------------------------ */
/* settings — single row, lazy defaults (storage rule 5)               */
/* ------------------------------------------------------------------ */

const SETTINGS_ID = "settings";

export const DEFAULT_SETTINGS: SettingsRow = {
  id: SETTINGS_ID,
  notificationsEnabled: false,
};

export const settingsRepository = {
  /** Read-with-default-create (writes when missing) — for non-live reads. */
  async get(): Promise<SettingsRow> {
    const existing = await db.settings.get(SETTINGS_ID);
    if (existing !== undefined) return { ...DEFAULT_SETTINGS, ...existing };
    await db.settings.add(DEFAULT_SETTINGS);
    return { ...DEFAULT_SETTINGS };
  },
  /** Pure read for live queries — never writes (Dexie liveQuery rule). */
  async observe(): Promise<SettingsRow> {
    const row = await db.settings.get(SETTINGS_ID);
    return { ...DEFAULT_SETTINGS, ...(row ?? {}) };
  },
  async save(row: SettingsRow): Promise<void> {
    await db.settings.put({ ...row, id: SETTINGS_ID });
  },
};

/** Used by import (replace-all): wipes user data, keeps settings. */
export async function wipeUserData(): Promise<void> {
  await db.transaction("rw", db.plants, db.careLog, async () => {
    await db.careLog.clear();
    await db.plants.clear();
  });
}
