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
  PerenualMatch,
  PlantRow,
  SettingsRow,
  SpeciesRow,
} from "./db";
import {
  searchSpecies,
  toSpeciesRef,
  type SpeciesMatch,
} from "../domain/search";
import { completeActivity, undoCompleteActivity } from "../domain/schedule";
import type { ActivityType } from "./db";

/** Search result carrying the full catalog row (needed to derive the plan). */
export type CatalogMatch = Omit<SpeciesMatch, "species"> & {
  species: SpeciesRow;
};

/** Re-export so the storage contract ("all access via repositories") holds. */
export { db };
export type {
  ActivityType,
  CareGuideSection,
  CareInfoPayload,
  CareInfoRow,
  CareLogRow,
  EnrichmentStatus,
  ExternalSpeciesSummary,
  PerenualImage,
  PerenualMatch,
  PerenualMatchedBy,
  PerenualMatchState,
  PerenualSpeciesDetails,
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
  /** Every catalog row, bundled and external-only (plant-detail lookups). */
  async all(): Promise<SpeciesRow[]> {
    return db.species.toArray();
  },
  /** Bundled rows only (data-model.md §2 repository visibility): the "50
   *  bundled species" expectation and add-plant search never see external
   *  catalog entries. Missing catalogOrigin means bundled. */
  async allBundled(): Promise<SpeciesRow[]> {
    const rows = await db.species.toArray();
    return rows.filter(isBundledCatalogRow);
  },
  async get(id: string): Promise<SpeciesRow | undefined> {
    return db.species.get(id);
  },
  /** FR-001: ranking per domain contract §7; returns full catalog rows so
   *  the add-plant flow keeps careBaseline after a search selection.
   *  Bundled-only (research §R4): external-only rows must not change the
   *  bundled search results (combined external search arrives separately). */
  async search(query: string): Promise<CatalogMatch[]> {
    const rows = await db.species.toArray();
    const bundled = rows.filter(isBundledCatalogRow);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return searchSpecies(
      bundled.map((row) => toSpeciesRef(row)),
      query,
    ).map((match) => {
      const full = byId.get(match.species.id);
      if (full === undefined) {
        throw new Error(`Search returned unknown species ${match.species.id}`);
      }
      return { ...match, species: full };
    });
  },
  /** Bundled seed emptiness (storage-export contract): counts bundled rows
   *  only — external-only entries must never suppress first-run seeding. */
  async isEmpty(): Promise<boolean> {
    return (await this.allBundled()).length === 0;
  },
};

/** data-model.md §2 — missing catalogOrigin means a bundled seed row. */
function isBundledCatalogRow(row: SpeciesRow): boolean {
  return row.catalogOrigin === undefined || row.catalogOrigin === "bundled";
}

/**
 * data-model.md §2 — persists a new PerenualMatch and, in the SAME
 * transaction, deletes only this species' prior Perenual snapshot when the
 * confirmed identity is gone or changed (matched → any other state, or a
 * different selected id). Bundled care rows, plants, and schedules are never
 * touched by a match change (storage-export contract).
 */
export async function replaceSpeciesMatch(
  speciesId: string,
  match: PerenualMatch,
): Promise<void> {
  await db.transaction("rw", db.species, db.careInfo, async () => {
    const existing = await db.species.get(speciesId);
    if (existing === undefined) {
      throw new Error(`Unknown species ${speciesId}`);
    }
    const previousSelected =
      existing.perenual?.state === "matched"
        ? existing.perenual.selectedId
        : undefined;
    await db.species.update(speciesId, { perenual: match });
    const nextSelected =
      match.state === "matched" ? match.selectedId : undefined;
    if (previousSelected !== undefined && previousSelected !== nextSelected) {
      await db.careInfo.delete(`${speciesId}::perenual`);
    }
  });
}

/* ------------------------------------------------------------------ */
/* external-only species + plant creation (US3, data-model §2/§4)       */
/* ------------------------------------------------------------------ */

export interface ExternalSpeciesPlantCreation {
  /** The validated external-only species row (`perenual:<selectedId>`). */
  species: SpeciesRow;
  /** The brand-new plant row; an existing plant is never written. */
  plant: PlantRow;
  /** Optional already-validated preview snapshot to cache atomically. */
  snapshot: CareInfoRow | null;
}

/**
 * US3 transactional add (storage-export contract): writes the external-only
 * species, the new plant, and any preview snapshot in ONE Dexie transaction
 * over species+plants+careInfo — a failure rolls all three back so no orphan
 * species/plant/snapshot can survive. It NEVER updates an existing plant.
 */
export async function addExternalSpeciesWithPlant(
  input: ExternalSpeciesPlantCreation,
): Promise<{ species: SpeciesRow; plant: PlantRow }> {
  await db.transaction("rw", db.species, db.plants, db.careInfo, async () => {
    if ((await db.species.get(input.species.id)) !== undefined) {
      throw new Error(`Species ${input.species.id} already exists on this device.`);
    }
    if ((await db.plants.get(input.plant.id)) !== undefined) {
      throw new Error(`Plant ${input.plant.id} already exists on this device.`);
    }
    await db.species.add(input.species);
    await db.plants.add(input.plant);
    if (input.snapshot !== null) {
      await db.careInfo.put(input.snapshot);
    }
  });
  return { species: input.species, plant: input.plant };
}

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

/**
 * Undo of the newest recorded completion (007 UX-07, one transaction): the
 * schedule is re-anchored on the previous same-type completion (or the
 * plant's start) and the undone log entry is removed. Guarded: only the
 * entry whose date equals the activity's live `lastCompletedAt` can be
 * undone, so a re-dated record or a stale second caller can never roll the
 * schedule back twice.
 */
export async function undoCompletedActivity(input: {
  plantId: string;
  type: ActivityType;
  addedAt: string;
}): Promise<void> {
  await db.transaction("rw", db.plants, db.careLog, async () => {
    const plant = await db.plants.get(input.plantId);
    if (plant === undefined) {
      throw new Error(`Plant ${input.plantId} not found.`);
    }
    const activity = plant.activities.find(
      (candidate) => candidate.type === input.type,
    );
    if (activity === undefined) {
      throw new Error(
        `Plant ${input.plantId} has no "${input.type}" activity to undo.`,
      );
    }
    const entries = await db.careLog
      .where("[plantId+completedAt]")
      .between([input.plantId, ""], [input.plantId, "￿"])
      .toArray();
    const sameType = entries
      .filter((candidate) => candidate.type === input.type)
      .sort(
        (a, b) =>
          b.completedAt.localeCompare(a.completedAt) || b.id.localeCompare(a.id),
      );
    const latest = sameType[0];
    if (latest === undefined) {
      throw new Error(`No recorded ${input.type} completion to undo.`);
    }
    if (latest.completedAt !== activity.lastCompletedAt) {
      throw new Error(
        `The latest ${input.type} record no longer matches the current schedule.`,
      );
    }
    const updatedActivity = undoCompleteActivity(
      activity,
      sameType[1]?.completedAt ?? null,
      input.addedAt,
    );
    const activities = plant.activities.map((candidate) =>
      candidate.type === input.type ? updatedActivity : candidate,
    );
    await db.plants.update(input.plantId, { activities });
    await db.careLog.delete(latest.id);
  });
}

/* ------------------------------------------------------------------ */
/* care log — append on completion; explicit user corrections         */
/* (004 follow-up) may edit or delete an existing entry               */
/* ------------------------------------------------------------------ */

export const careLogRepository = {
  async add(row: CareLogRow): Promise<void> {
    await db.careLog.add(row);
  },
  /** Replace one entry (explicit correction). `put` keeps the row shape;
   *  omitting `note` clears it, exactly like a whole-row replace. */
  async update(row: CareLogRow): Promise<void> {
    await db.careLog.put(row);
  },
  /** Remove one entry (explicit correction, behind a confirmation). */
  async delete(id: string): Promise<void> {
    await db.careLog.delete(id);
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
  /** Combined live rendering only — never pick a newest row across sources. */
  async bySpecies(speciesId: string): Promise<CareInfoRow[]> {
    return db.careInfo.where("speciesId").equals(speciesId).toArray();
  },
  /** Source-specific read (storage-export contract): selects bundled and
   *  Perenual rows independently by their `speciesId::sourceId` key. */
  async bySpeciesAndSource(
    speciesId: string,
    sourceId: CareInfoRow["sourceId"],
  ): Promise<CareInfoRow | undefined> {
    return db.careInfo.get(`${speciesId}::${sourceId}`);
  },
  /** Identity-checked Perenual read (data-model.md §3): the cached snapshot
   *  is served only while its externalSpeciesId still equals the species'
   *  selected Perenual ID — content never shows under a changed match. */
  async perenualSnapshot(
    speciesId: string,
    externalSpeciesId: number,
  ): Promise<CareInfoRow | undefined> {
    const row = await db.careInfo.get(`${speciesId}::perenual`);
    if (row === undefined || row.externalSpeciesId !== externalSpeciesId) {
      return undefined;
    }
    return row;
  },
  async upsert(row: CareInfoRow): Promise<void> {
    await db.careInfo.put(row);
  },
  /** Source-specific delete (storage-export contract): e.g. a changed match
   *  removes only the prior Perenual row and never the bundled entry. */
  async deleteForSource(
    speciesId: string,
    sourceId: CareInfoRow["sourceId"],
  ): Promise<void> {
    await db.careInfo.delete(`${speciesId}::${sourceId}`);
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
  /** data-model.md §1 default — enrichment starts disabled (missing field on
   *  pre-existing rows also reads as disabled). */
  enrichmentEnabled: false,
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
  /** Narrow enrichment/preference patches (storage-export contract):
   *  only the patched keys change; every other field — including the saved
   *  credential and connection status — survives. Reminder toggles must use
   *  this instead of whole-row saves so they cannot erase enrichment state.
   *  An explicit `undefined` patch value CLEARS a field (credential removal),
   *  so its property is absent after the patch. */
  async update(patch: Partial<Omit<SettingsRow, "id">>): Promise<void> {
    await db.transaction("rw", db.settings, async () => {
      const existing = await db.settings.get(SETTINGS_ID);
      const merged: SettingsRow = {
        ...DEFAULT_SETTINGS,
        ...(existing ?? {}),
      };
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) {
          delete (merged as unknown as Record<string, unknown>)[key];
        } else {
          (merged as unknown as Record<string, unknown>)[key] = value;
        }
      }
      merged.id = SETTINGS_ID;
      await db.settings.put(merged);
    });
  },
};

/** Used by import (replace-all): wipes user data, keeps settings. */
export async function wipeUserData(): Promise<void> {
  await db.transaction("rw", db.plants, db.careLog, async () => {
    await db.careLog.clear();
    await db.plants.clear();
  });
}
