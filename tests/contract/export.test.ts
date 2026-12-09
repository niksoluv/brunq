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
} from "../../src/data/export";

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
    expect(doc.version).toBe(1);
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
    const result = validateBackup({ ...valid, version: 2 });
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
