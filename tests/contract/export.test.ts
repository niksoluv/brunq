import { beforeEach, describe, expect, it } from "vitest";
import {
  db,
  ensureSeeded,
  plantsRepository,
  careLogRepository,
  settingsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import {
  exportCollection,
  validateBackup,
  validateBackupJson,
  importBackup,
  type BackupDocument,
  type BackupExternalSpecies,
} from "../../src/data/export";
import { setEnrichmentDiagnostics, type EnrichmentDiagnosticEvent } from "../../src/services/enrichment";

beforeEach(async () => {
  await db.plants.clear();
  await db.careLog.clear();
  await db.careInfo.clear();
  await db.settings.clear();
  await ensureSeeded();
});

async function seedTwo(): Promise<void> {
  const a: PlantRow = {
    id: "11111111-1111-4111-8111-111111111111",
    speciesId: "monstera-deliciosa",
    displayName: "Monstera A",
    location: "living room",
    addedAt: "2026-11-01",
    activities: [
      { type: "watering", intervalDays: 7, lastCompletedAt: "2026-12-05", nextDueAt: "2026-12-12" },
    ],
  };
  const b: PlantRow = {
    id: "22222222-2222-4222-8222-222222222222",
    speciesId: null,
    displayName: "Mystery",
    addedAt: "2026-11-10",
    activities: [
      { type: "watering", intervalDays: 14, lastCompletedAt: null, nextDueAt: "2026-11-24" },
    ],
  };
  await plantsRepository.add(a);
  await plantsRepository.add(b);
  await careLogRepository.add({
    id: "log-a",
    plantId: a.id,
    type: "watering",
    completedAt: "2026-12-05",
    note: "thoroughly",
  });
}

describe("exportCollection (FR-013, export-format.md)", () => {
  it("produces the documented schema with plants + nested log entries", async () => {
    await seedTwo();
    const doc = await exportCollection();
    expect(doc.format).toBe("brunq2.0-backup");
    // US3 T039: backups are version 2 (with externalSpecies) from now on.
    expect(doc.version).toBe(2);
    expect(doc.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(doc.plants).toHaveLength(2);
    const first = doc.plants.find((p) => p.id === "11111111-1111-4111-8111-111111111111")!;
    expect(first.activities[0]!.intervalDays).toBe(7);
    expect(first.logEntries).toHaveLength(1);
    expect(first.logEntries[0]!.note).toBe("thoroughly");
  });

  it("never exports settings or secrets (data-model Settings.enrichmentApiKey)", async () => {
    await seedTwo();
    const settings = await settingsRepository.get();
    await settingsRepository.save({ ...settings, enrichmentApiKey: "s3cr3t" });

    const doc = await exportCollection();
    const json = JSON.stringify(doc);
    expect(json).not.toContain("s3cr3t");
    expect(json).not.toContain("enrichmentApiKey");
    expect(json).not.toContain("notificationsEnabled");
  });

  it("exports an empty collection legally (invariant 5)", async () => {
    const doc = await exportCollection();
    expect(doc.plants).toEqual([]);
    expect(validateBackup(doc).ok).toBe(true);
  });
});

describe("validateBackup (export-format.md invariants 1–6)", () => {
  const validPlant = {
    id: "33333333-3333-4333-8333-333333333333",
    speciesId: "monstera-deliciosa",
    addedAt: "2026-12-01",
    activities: [
      { type: "watering" as const, intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-08" },
    ],
    logEntries: [],
  };
  const valid: BackupDocument = {
    format: "brunq2.0-backup",
    version: 1,
    exportedAt: "2026-12-08T10:00:00.000Z",
    plants: [validPlant],
  };

  it("accepts a valid document", () => {
    expect(validateBackup(valid).ok).toBe(true);
  });

  it("reports a specific error for a wrong format string", () => {
    const result = validateBackup({ ...valid, format: "other-backup" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/format/i);
  });

  it("reports a specific error for an unsupported version", () => {
    // US3 T039: v2 is now SUPPORTED; the rejected version becomes 3+.
    const result = validateBackup({ ...valid, version: 3 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/version/i);
  });

  it("names the exact field for a bad date", () => {
    const bad = JSON.parse(JSON.stringify(valid));
    bad.plants[0]!.addedAt = "not-a-date";
    const result = validateBackup(bad);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/addedAt/);
  });

  it("names the exact field for a non-slug speciesId", () => {
    const bad = JSON.parse(JSON.stringify(valid));
    bad.plants[0]!.speciesId = 12345;
    const result = validateBackup(bad);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/speciesId/);
  });

  it("rejects duplicate log entry ids within the document", () => {
    const bad = JSON.parse(JSON.stringify(valid));
    bad.plants[0]!.logEntries = [
      { id: "dup", type: "watering", completedAt: "2026-12-05" },
      { id: "dup", type: "watering", completedAt: "2026-12-06" },
    ];
    const result = validateBackup(bad);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/unique/i);
  });

  it("rejects schema-invalid intervals with the field named", () => {
    const bad = JSON.parse(JSON.stringify(valid));
    bad.plants[0]!.activities[0]!.intervalDays = 0;
    const result = validateBackup(bad);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/intervalDays/);
  });

  it("reports malformed JSON with an error, not an exception", () => {
    const result = validateBackupJson("{not json");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/\S+/);
  });
});

describe("importBackup (replace-all, rule 4 re-computation)", () => {
  it("replaces the whole collection and recomputes next due from the anchor", async () => {
    await seedTwo();
    const doc = await exportCollection();

    // Wreck the live state so we can prove replace-all semantics.
    await plantsRepository.add({
      id: "fresh-plant",
      speciesId: null,
      addedAt: "2026-12-08",
      activities: [],
    });
    expect((await plantsRepository.list()).length).toBe(3);

    const restored = validateBackup(JSON.parse(JSON.stringify(doc)));
    if (!restored.ok) throw new Error(restored.error);
    await importBackup(restored.document);

    const restoredList = await plantsRepository.list();
    expect(restoredList).toHaveLength(2);
    expect(restoredList.some((p) => p.id === "fresh-plant")).toBe(false);

    const first = restoredList.find((p) => p.id === "11111111-1111-4111-8111-111111111111")!;
    const watering = first.activities[0]!;
    // Recomputed from lastCompleted 2026-12-05 + 7 — never trusted from file:
    // the file claims 2099 for this test after tampering during save? no —
    // trust test: seed again with a tampered nextDueAt below.
    expect(watering.nextDueAt).toBe("2026-12-12");
  });

  it("never trusts nextDueAt from the file (rule 4)", async () => {
    await seedTwo();
    const doc = JSON.parse(JSON.stringify(await exportCollection()));
    doc.plants[0]!.activities[0]!.nextDueAt = "2099-01-01";
    const restored = validateBackup(doc);
    if (!restored.ok) throw new Error(restored.error);
    await importBackup(restored.document);
    const plant = (await plantsRepository.get("11111111-1111-4111-8111-111111111111"))!;
    expect(plant.activities[0]!.nextDueAt).toBe("2026-12-12");
  });

  it("degrades unknown species slugs to the generic plan (rule 4/edge case)", async () => {
    await seedTwo();
    const doc = JSON.parse(JSON.stringify(await exportCollection()));
    doc.plants[0]!.speciesId = "no-such-species";
    const restored = validateBackup(doc);
    if (!restored.ok) throw new Error(restored.error);
    await importBackup(restored.document);
    const plant = (await plantsRepository.get("11111111-1111-4111-8111-111111111111"))!;
    expect(plant.speciesId).toBeNull(); // species-unknown, keeps history
    expect(plant.activities.length).toBe(1);
  });

  it("regenerates ids on log-id collisions (rule 5/6)", async () => {
    await seedTwo();
    const doc = JSON.parse(JSON.stringify(await exportCollection()));
    const restored = validateBackup(doc);
    if (!restored.ok) throw new Error(restored.error);
    await importBackup(restored.document);
    // Import twice with an unchanged document: old rows were replaced, so
    // the re-imported log id would collide unless regenerated.
    await importBackup(restored.document);
    const entries = await careLogRepository.byPlant("11111111-1111-4111-8111-111111111111");
    expect(entries).toHaveLength(1);
    expect(entries[0]!.note).toBe("thoroughly");
  });
});

/* ------------------------------------------------------------------ */
/* 003 US3 (T033) — backup v2: external-only species portability        */
/* ------------------------------------------------------------------ */

function externalSpeciesRow(selectedId: number): Record<string, unknown> {
  return {
    id: `perenual:${selectedId}`,
    commonName: "Window Monstera",
    botanicalName: "Monstera deliciosa",
    aliases: ["window friend"],
    careBaseline: { wateringIntervalDays: selectedId === 901 ? 10 : 14 },
    sourceNote: "Species content supplied by Perenual (perenual.com).",
    catalogOrigin: "perenual",
    baselineOrigin: "perenual",
    perenual: {
      state: "matched",
      selectedId,
      candidates: [],
      matchedBy: "external",
      checkedAt: "2026-12-12T08:00:00.000Z",
    },
  };
}

async function seedExternalCollection(): Promise<void> {
  // Bundled plant + TWO external species; only one is plant-referenced.
  await db.species.put(externalSpeciesRow(901) as never);
  await db.species.put(externalSpeciesRow(902) as never); // unreferenced
  await db.plants.put({
    id: "ext-plant-1",
    speciesId: "perenual:901",
    displayName: "Fernmark pot",
    location: "bedroom",
    addedAt: "2026-12-12",
    activities: [
      { type: "watering", intervalDays: 10, lastCompletedAt: null, nextDueAt: "2026-12-22" },
    ],
  });
  await db.plants.put({
    id: "bund-plant-1",
    speciesId: "monstera-deliciosa",
    addedAt: "2026-12-01",
    activities: [
      { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-08" },
    ],
  });
}

describe("backup v2 export (003 T039, storage-export.md)", () => {
  it("writes version 2 with only the referenced external definitions", async () => {
    await seedExternalCollection();
    const doc = await exportCollection();
    expect(doc.version).toBe(2);
    expect(doc.externalSpecies).toHaveLength(1); // 902 is unreferenced
    const entry = doc.externalSpecies![0]!;
    expect(entry).toEqual({
      id: "perenual:901",
      selectedPerenualId: 901,
      commonName: "Window Monstera",
      botanicalName: "Monstera deliciosa",
      aliases: ["window friend"],
      careBaseline: { wateringIntervalDays: 10 },
      baselineOrigin: "perenual",
      sourceNote: "Species content supplied by Perenual (perenual.com).",
      catalogOrigin: "perenual",
    } satisfies BackupExternalSpecies);
    // No candidates, snapshots, connection status, or credentials.
    expect(JSON.stringify(doc)).not.toContain("candidates");
    expect(JSON.stringify(doc)).not.toContain("careGuides");
  });

  it("exports v2 with an empty external species list when none referenced", async () => {
    await seedTwo();
    const doc = await exportCollection();
    expect(doc.version).toBe(2);
    expect(doc.externalSpecies).toEqual([]);
    expect(validateBackup(doc).ok).toBe(true);
  });

  it("keeps credentials, authenticated URLs, and cache payloads out of the backup", async () => {
    await seedExternalCollection();
    await db.settings.put({
      id: "settings",
      notificationsEnabled: false,
      enrichmentApiKey: "sentinel-not-a-real-credential",
      enrichmentEnabled: true,
      enrichmentStatus: "connected",
      enrichmentStatusAt: "2026-12-12T08:00:00.000Z",
    });
    await db.careInfo.put({
      id: "perenual:901::perenual",
      speciesId: "perenual:901",
      sourceId: "perenual",
      sourceName: "Perenual",
      sourceUrl: "https://www.perenual.com/",
      fetchedAt: "2026-12-12T09:00:00.000Z",
      externalSpeciesId: 901,
      payload: { tips: [], speciesDetails: { externalId: 901, commonName: "Window Monstera", scientificNames: ["Monstera deliciosa"] }, careGuides: [] },
    });
    const json = JSON.stringify(await exportCollection());
    expect(json).not.toContain("sentinel-not-a-real-credential");
    expect(json).not.toContain("/api/");
    expect(json).not.toContain("speciesDetails");
    expect(json).not.toContain("enrichmentApiKey");
    expect(json).not.toContain("enrichmentStatus");
  });
});

/* ------------------------------------------------------------------ */
/* 005 T023 — provider images/license stay out of backups              */
/* ------------------------------------------------------------------ */

describe("backup v2 excludes cached provider images (005, FR-011)", () => {
  it("never exports image URLs or license metadata from the snapshot", async () => {
    await seedExternalCollection();
    await db.careInfo.put({
      id: "perenual:901::perenual",
      speciesId: "perenual:901",
      sourceId: "perenual",
      sourceName: "Perenual",
      sourceUrl: "https://www.perenual.com/",
      fetchedAt: "2026-12-12T09:00:00.000Z",
      externalSpeciesId: 901,
      payload: {
        tips: [],
        speciesDetails: {
          externalId: 901,
          commonName: "Window Monstera",
          scientificNames: ["Monstera deliciosa"],
          image: {
            url: "https://images.invalid/window-monstera-hero.jpg",
            thumbnailUrl: "https://images.invalid/window-monstera-thumb.jpg",
            licenseName: "CC BY-SA 4.0",
            licenseUrl: "https://licenses.invalid/by-sa/4.0",
          },
        },
        careGuides: [],
      },
    });

    const doc = await exportCollection();
    const json = JSON.stringify(doc);
    expect(json).not.toContain("images.invalid");
    expect(json).not.toContain("licenses.invalid");
    expect(json).not.toContain("CC BY-SA");
    expect(json).not.toContain("licenseName");
    expect(json).not.toContain("licenseUrl");
    expect(json).not.toContain("thumbnailUrl");
    // Cached snapshots remain excluded as a whole.
    expect(json).not.toContain("speciesDetails");
    expect(json).not.toContain("careGuides");

    // The portable species definition is unchanged: no image fields at all.
    expect(doc.externalSpecies).toHaveLength(1);
    expect(Object.keys(doc.externalSpecies![0]!).sort()).toEqual([
      "aliases",
      "baselineOrigin",
      "botanicalName",
      "careBaseline",
      "catalogOrigin",
      "commonName",
      "id",
      "selectedPerenualId",
      "sourceNote",
    ]);
    expect(validateBackup(doc).ok).toBe(true);
  });
});

describe("backup v2 import (003 T039)", () => {
  it("round-trips external species, plants, and schedules; keeps bundled records and settings", async () => {
    await seedExternalCollection();
    const settingsBefore = await settingsRepository.get();
    await db.settings.put({ ...settingsBefore, enrichmentApiKey: "sentinel-not-a-real-credential" });
    const doc = JSON.parse(JSON.stringify(await exportCollection()));
    const plantsBefore = doc.plants as { id: string; activities: unknown }[];
    const logsBefore = await db.careLog.toArray();
    void logsBefore;

    // Wipe user data EXCEPT the bundled catalog and settings to simulate a
    // fresh device with only the bundled base.
    await db.plants.clear();
    await db.careLog.clear();
    await db.careInfo.clear();
    for (const row of await db.species.toArray()) {
      if (row.catalogOrigin === "perenual" || row.id.startsWith("perenual:")) {
        await db.species.delete(row.id);
      }
    }
    expect((await plantsRepository.list()).length).toBe(0);

    const restored = validateBackup(doc);
    if (!restored.ok) throw new Error(restored.error);
    await importBackup(restored.document);

    // The external-only species identity was restored before references were
    // resolved; plants keep names, identity, and their schedule offline.
    const speciesRow = await db.species.get("perenual:901");
    expect(speciesRow).toMatchObject({
      id: "perenual:901",
      catalogOrigin: "perenual",
      baselineOrigin: "perenual",
    });
    expect(speciesRow!.perenual).toMatchObject({
      state: "matched",
      selectedId: 901,
      matchedBy: "external",
    });
    expect(speciesRow!.perenual!.candidates).toEqual([]); // never restored
    const plant = (await plantsRepository.get("ext-plant-1"))!;
    expect(JSON.stringify(plant.activities)).toBe(
      JSON.stringify((plantsBefore as { id: string; activities: unknown }[]).find((p) => p.id === "ext-plant-1")!.activities),
    );
    expect(plant.speciesId).toBe("perenual:901");
    // Bundled records were never touched or reseeded.
    expect(await db.species.get("monstera-deliciosa")).not.toBeUndefined();
    expect((await db.species.toArray()).filter((row) => row.catalogOrigin === "perenual")).toHaveLength(1);
    // Settings and the credential survive every import.
    expect((await settingsRepository.get()).enrichmentApiKey).toBe("sentinel-not-a-real-credential");
    // Care-info caches were cleared atomically with the import.
    expect(await db.careInfo.count()).toBe(0);
    // The imported external plant resolves from its imported species.
    expect(plant.speciesId !== null && speciesRow !== undefined).toBe(true);
  });

  it("rejects an unresolved external reference before any mutation, with one failure event", async () => {
    await seedExternalCollection();
    const events: EnrichmentDiagnosticEvent[] = [];
    setEnrichmentDiagnostics((event) => events.push(event));
    const doc = JSON.parse(JSON.stringify(await exportCollection()));
    doc.plants[0]!.speciesId = "perenual:999"; // no such exported definition
    expect(validateBackup(doc).ok).toBe(false);
    const plantsBefore = JSON.stringify(await db.plants.toArray());
    const speciesBefore = JSON.stringify(await db.species.toArray());
    const logsBefore = JSON.stringify(await db.careLog.toArray());
    await expect(importBackup(doc)).rejects.toThrow(/perenual:999/i);
    expect(JSON.stringify(await db.plants.toArray())).toBe(plantsBefore);
    expect(JSON.stringify(await db.species.toArray())).toBe(speciesBefore);
    expect(JSON.stringify(await db.careLog.toArray())).toBe(logsBefore);
    const importEvents = events.filter((event) => event.operation === "importBackup");
    expect(importEvents).toHaveLength(1);
    expect(importEvents[0]).toMatchObject({ outcome: "failure", nextAction: "checkBackup" });
    // No backup contents leak through diagnostics.
    expect(JSON.stringify(events)).not.toContain("Fernmark pot");
  });

  it("names the exact field for malformed external species entries", async () => {
    await seedExternalCollection();
    const doc = JSON.parse(JSON.stringify(await exportCollection()));

    const badWatering = JSON.parse(JSON.stringify(doc));
    badWatering.externalSpecies[0]!.careBaseline.wateringIntervalDays = 0;
    const wateringResult = validateBackup(badWatering);
    expect(wateringResult.ok).toBe(false);
    if (!wateringResult.ok) expect(wateringResult.error).toMatch(/wateringIntervalDays/);

    const badOrigin = JSON.parse(JSON.stringify(doc));
    badOrigin.externalSpecies[0]!.baselineOrigin = "bundled";
    const originResult = validateBackup(badOrigin);
    expect(originResult.ok).toBe(false);
    if (!originResult.ok) expect(originResult.error).toMatch(/baselineOrigin/);

    const badId = JSON.parse(JSON.stringify(doc));
    badId.externalSpecies[0]!.selectedPerenualId = 999; // does not match the id suffix
    const idResult = validateBackup(badId);
    expect(idResult.ok).toBe(false);
    if (!idResult.ok) expect(idResult.error).toMatch(/selectedPerenualId/);

    // US3-phase-6 NIT: unknown careBaseline INNER keys are stripped during
    // validation — they cannot ride into the restored species rows.
    const sneaky = JSON.parse(JSON.stringify(doc));
    sneaky.externalSpecies[0]!.careBaseline.sneakyExtra = "ride-along";
    const sneakyResult = validateBackup(sneaky);
    expect(sneakyResult.ok).toBe(true);
    if (!sneakyResult.ok) throw new Error(sneakyResult.error);
    expect(
      (sneakyResult.document.externalSpecies![0]!.careBaseline as Record<string, unknown>)
        .sneakyExtra,
    ).toBeUndefined();
  });

  it("treats catalogOrigin-missing perenual-shaped rows as bundled (phase-6 NIT)", async () => {
    // data-model §2 compat rule: a catalogOrigin-missing row means BUNDLED —
    // an out-of-band row whose id merely uses the "perenual:" shape is NOT
    // part of the external set: an import neither exports it nor deletes it.
    await db.species.put({
      id: "perenual:950",
      commonName: "Out of band",
      botanicalName: "Outofband shape",
      aliases: [],
      careBaseline: { wateringIntervalDays: 14 },
      sourceNote: "Out-of-band row without a catalog origin marker.",
      // catalogOrigin deliberately ABSENT.
    });
    await seedExternalCollection(); // adds a marker-bearing row too
    const v1Doc = {
      format: "brunq2.0-backup" as const,
      version: 1 as const,
      exportedAt: "2026-12-01T10:00:00.000Z",
      plants: [
        {
          id: "old-bundled-2",
          speciesId: "monstera-deliciosa",
          addedAt: "2026-12-01",
          activities: [
            { type: "watering" as const, intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-08" },
          ],
          logEntries: [],
        },
      ],
    };
    await importBackup(v1Doc);
    // The marker-bearing external-only row was deleted...
    expect(await db.species.get("perenual:901")).toBeUndefined();
    // ...while the out-of-band row SURVIVED (it is not external-only).
    expect(await db.species.get("perenual:950")).not.toBeUndefined();
  });

  it("stays v1-compatible: unknown slugs degrade, external-only species are cleared, settings retained", async () => {    await seedExternalCollection();
    const v1Doc = {
      format: "brunq2.0-backup" as const,
      version: 1 as const,
      exportedAt: "2026-12-01T10:00:00.000Z",
      plants: [
        {
          id: "old-bundled",
          speciesId: "monstera-deliciosa",
          addedAt: "2026-12-01",
          activities: [
            { type: "watering" as const, intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-08" },
          ],
          logEntries: [],
        },
        {
          id: "old-unknown",
          speciesId: "no-such-species",
          addedAt: "2026-12-02",
          activities: [
            { type: "watering" as const, intervalDays: 14, lastCompletedAt: null, nextDueAt: "2026-12-16" },
          ],
          logEntries: [],
        },
      ],
    };
    expect(validateBackup(v1Doc).ok).toBe(true);
    await importBackup(v1Doc);
    const plants = await plantsRepository.list();
    expect(plants).toHaveLength(2);
    expect(plants.find((p) => p.id === "old-unknown")!.speciesId).toBeNull();
    // The previous external-only set is removed as part of the replace-all.
    expect((await db.species.toArray()).filter((row) => row.catalogOrigin === "perenual")).toHaveLength(0);
    // Settings survive.
    expect((await settingsRepository.get()).enrichmentApiKey).toBeUndefined();
  });

  it("emits exactly one sanitized importBackup success event per import", async () => {
    await seedExternalCollection();
    const events: EnrichmentDiagnosticEvent[] = [];
    setEnrichmentDiagnostics((event) => events.push(event));
    const doc = JSON.parse(JSON.stringify(await exportCollection()));
    const restored = validateBackup(doc);
    if (!restored.ok) throw new Error(restored.error);
    await importBackup(restored.document);
    const importEvents = events.filter((event) => event.operation === "importBackup");
    expect(importEvents).toHaveLength(1);
    expect(importEvents[0]).toMatchObject({ outcome: "success", nextAction: "none" });
    // The event carries no backup contents (plant names, locations, species).
    expect(JSON.stringify(events)).not.toContain("Fernmark pot");
    expect(JSON.stringify(events)).not.toContain("Window Monstera");
    setEnrichmentDiagnostics(undefined);
  });
});
