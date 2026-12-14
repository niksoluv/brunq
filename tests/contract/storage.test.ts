import { beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import seedData from "../../src/data/seed/species.json";
import {
  careInfoRepository,
  careLogRepository,
  db,
  ensureSeeded,
  plantsRepository,
  settingsRepository,
  speciesRepository,
  type PlantRow,
  type SpeciesRow,
} from "../../src/data/repositories";

/** Fresh database per test: close, delete the underlying store, reopen. */
async function freshDb(): Promise<void> {
  db.close();
  await Dexie.delete("brunq-plant-care");
  await db.open();
}

const plantFixture: PlantRow = {
  id: "p1",
  speciesId: "monstera-deliciosa",
  displayName: "Big monstera",
  location: "living room",
  addedAt: "2026-12-01",
  activities: [
    {
      type: "watering",
      intervalDays: 7,
      lastCompletedAt: null,
      nextDueAt: "2026-12-08",
    },
  ],
};

beforeEach(async () => {
  await freshDb();
});

describe("seeding (storage contract rule 1)", () => {
  it("loads the 50-species catalog into an empty database", async () => {
    await ensureSeeded();
    const species = await speciesRepository.all();
    expect(species.length).toBe(50);
    expect(species.some((s) => s.id === "monstera-deliciosa")).toBe(true);
  });

  it("is idempotent — never duplicates or overwrites", async () => {
    await ensureSeeded();
    // A normal app start never re-seeds over existing rows.
    await ensureSeeded();
    const species = await speciesRepository.all();
    expect(species.length).toBe(50);
  });
});

describe("plants + careLog repositories", () => {
  it("persists a plant with its derived activities", async () => {
    await plantsRepository.add(plantFixture);
    const loaded = await plantsRepository.get("p1");
    expect(loaded).toBeDefined();
    expect(loaded!.activities[0]!.type).toBe("watering");
    expect(loaded!.activities[0]!.nextDueAt).toBe("2026-12-08");
  });

  it("cascade-deletes careLog entries with the plant in one transaction (FR-015)", async () => {
    await plantsRepository.add(plantFixture);
    await careLogRepository.add({
      id: "log1",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-12-05",
    });
    await careLogRepository.add({
      id: "log2",
      plantId: "p1",
      type: "repotting",
      completedAt: "2026-11-01",
      note: "upgraded pot",
    });
    await plantsRepository.delete("p1");

    expect(await plantsRepository.get("p1")).toBeUndefined();
    expect(await careLogRepository.byPlant("p1")).toEqual([]);
  });

  it("careLog corrections replace or remove exactly one entry (004 follow-up)", async () => {
    await plantsRepository.add(plantFixture);
    await careLogRepository.add({
      id: "log1",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-12-05",
      note: "soil was dry",
    });
    await careLogRepository.add({
      id: "log2",
      plantId: "p1",
      type: "fertilizing",
      completedAt: "2026-12-06",
    });

    // Explicit correction: replace one row, keeping the row shape.
    await careLogRepository.update({
      id: "log1",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-12-07",
    });
    let entries = await careLogRepository.byPlant("p1");
    expect(entries.map((entry) => entry.id)).toEqual(["log1", "log2"]);
    expect(entries.find((entry) => entry.id === "log1")).toEqual({
      id: "log1",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-12-07",
    });
    expect(entries.find((entry) => entry.id === "log2")).toEqual({
      id: "log2",
      plantId: "p1",
      type: "fertilizing",
      completedAt: "2026-12-06",
    });

    // Explicit removal: exactly one row disappears.
    await careLogRepository.delete("log1");
    entries = await careLogRepository.byPlant("p1");
    expect(entries.map((entry) => entry.id)).toEqual(["log2"]);
  });

  it("orders history newest-first by completedAt", async () => {
    await plantsRepository.add(plantFixture);
    await careLogRepository.add({ id: "a", plantId: "p1", type: "watering", completedAt: "2026-12-05" });
    await careLogRepository.add({ id: "b", plantId: "p1", type: "humidity", completedAt: "2026-12-06" });
    await careLogRepository.add({ id: "c", plantId: "p1", type: "repotting", completedAt: "2026-11-01" });
    const entries = await careLogRepository.byPlant("p1");
    expect(entries.map((e) => e.completedAt)).toEqual(["2026-12-06", "2026-12-05", "2026-11-01"]);
  });
});

describe("settings (storage contract rule 5)", () => {
  it("lazily creates safe defaults", async () => {
    const settings = await settingsRepository.get();
    expect(settings.notificationsEnabled).toBe(false);
    const count = await db.settings.count();
    expect(count).toBe(1);
    expect(settings.enrichmentApiKey).toBeUndefined();
  });

  it("round-trips saved settings", async () => {
    const settings = await settingsRepository.get();
    await settingsRepository.save({
      ...settings,
      notificationsEnabled: true,
      enrichmentApiKey: "secret-key",
    });
    const reloaded = await settingsRepository.get();
    expect(reloaded.notificationsEnabled).toBe(true);
    expect(reloaded.enrichmentApiKey).toBe("secret-key");
  });
});

describe("careInfo cache + species search", () => {
  it("upserts care info per species::source id", async () => {
    await careInfoRepository.upsert({
      id: "monstera-deliciosa::bundled",
      speciesId: "monstera-deliciosa",
      sourceId: "bundled",
      sourceName: "brunq bundled catalog",
      sourceUrl: "app://bundled-catalog",
      fetchedAt: "2026-12-08T10:00:00.000Z",
      payload: {
        light: "Bright, indirect light.",
        temperature: "18-29 °C",
        tips: ["Wipe leaves monthly."],
      },
    });
    await careInfoRepository.upsert({
      id: "monstera-deliciosa::bundled",
      speciesId: "monstera-deliciosa",
      sourceId: "bundled",
      sourceName: "brunq bundled catalog",
      sourceUrl: "app://bundled-catalog",
      fetchedAt: "2026-12-09T10:00:00.000Z",
      payload: { tips: ["Updated tip."], temperature: "18-29 °C" },
    });
    const rows = await careInfoRepository.bySpecies("monstera-deliciosa");
    expect(rows.length).toBe(1); // upsert, not duplicate
    expect(rows[0]!.fetchedAt).toBe("2026-12-09T10:00:00.000Z");
  });

  it("searches the catalog through the repository (FR-001)", async () => {
    await ensureSeeded();
    const results = await speciesRepository.search("monst");
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.species.id).toBe("monstera-deliciosa");
    const seeded = seedData.length;
    expect(seeded).toBe(50);
  });
});

/* ------------------------------------------------------------------ */
/* 003 enrichment records — backward compatibility (data-model §1–§3)   */
/* ------------------------------------------------------------------ */

describe("003: old rows stay valid without a database migration", () => {
  it("loads a pre-feature settings row with enrichment disabled and no status", async () => {
    // A settings row written before enrichment existed: no enrichment keys.
    await db.settings.put({ id: "settings", notificationsEnabled: true });
    const settings = await settingsRepository.get();
    expect(settings.notificationsEnabled).toBe(true);
    expect(settings.enrichmentEnabled).toBe(false);
    expect(settings.enrichmentApiKey).toBeUndefined();
    expect(settings.enrichmentStatus).toBeUndefined();
    expect(settings.enrichmentStatusAt).toBeUndefined();
  });

  it("loads a pre-feature settings row in live observe reads too", async () => {
    await db.settings.put({ id: "settings", notificationsEnabled: false });
    const settings = await settingsRepository.observe();
    expect(settings.enrichmentEnabled).toBe(false);
    expect(settings.enrichmentStatus).toBeUndefined();
  });

  it("reads pre-feature species rows as bundled with no match record", async () => {
    await ensureSeeded();
    const row = await speciesRepository.get("monstera-deliciosa");
    expect(row).toBeDefined();
    expect(row!.catalogOrigin === undefined || row!.catalogOrigin === "bundled").toBe(
      true,
    );
    expect(row!.baselineOrigin === undefined || row!.baselineOrigin === "bundled").toBe(
      true,
    );
    expect(row!.perenual).toBeUndefined();
  });

  it("reads a pre-feature cache row and is source-specific", async () => {
    // Legacy bundled payload only: no speciesDetails/careGuides/external id.
    await careInfoRepository.upsert({
      id: "monstera-deliciosa::bundled",
      speciesId: "monstera-deliciosa",
      sourceId: "bundled",
      sourceName: "brunq bundled catalog",
      sourceUrl: "app://bundled-catalog",
      fetchedAt: "2026-12-08T10:00:00.000Z",
      payload: {
        light: "Bright, indirect light.",
        temperature: "18-29 °C",
        tips: ["Wipe leaves monthly."],
      },
    });
    const bundled = await careInfoRepository.bySpeciesAndSource(
      "monstera-deliciosa",
      "bundled",
    );
    expect(bundled).toBeDefined();
    expect(bundled!.externalSpeciesId).toBeUndefined();
    expect(bundled!.payload.speciesDetails).toBeUndefined();
    expect(bundled!.payload.careGuides).toBeUndefined();
    expect(
      await careInfoRepository.bySpeciesAndSource("monstera-deliciosa", "perenual"),
    ).toBeUndefined();
    // Combined live reads still see the row.
    expect(await careInfoRepository.bySpecies("monstera-deliciosa")).toHaveLength(1);
  });
});

describe("003: origin-aware seeding and bundled-only search (data-model §2)", () => {
  const externalOnly: SpeciesRow = {
    id: "perenual:301",
    commonName: "External Starbloom",
    botanicalName: "Starbloom externica",
    aliases: [],
    careBaseline: { wateringIntervalDays: 14 },
    sourceNote: "Synthetic external catalog entry for tests",
    catalogOrigin: "perenual",
    baselineOrigin: "generic",
    perenual: {
      state: "matched",
      selectedId: 301,
      candidates: [],
      matchedBy: "external",
      checkedAt: "2026-12-10T09:00:00.000Z",
    },
  };

  it("seeds the bundled catalog even when an external-only row exists first", async () => {
    await db.species.put(externalOnly); // written before any seeding
    await ensureSeeded();
    const all = await speciesRepository.all();
    expect(all.length).toBe(51); // 50 bundled + the external-only row
    expect(await speciesRepository.allBundled()).toHaveLength(50);
    expect((await speciesRepository.get("perenual:301"))!.catalogOrigin).toBe(
      "perenual",
    );
  });

  it("keeps bundled search free of external-only records", async () => {
    await db.species.put(externalOnly);
    await ensureSeeded();
    const results = await speciesRepository.search("starbloom");
    expect(results).toHaveLength(0); // only the external row matches
    const bundledResults = await speciesRepository.search("monst");
    expect(bundledResults.length).toBeGreaterThan(0);
    expect(
      bundledResults.every((r) => !r.species.id.startsWith("perenual:")),
    ).toBe(true);
  });

  it("never seeds over external rows: seeding stays idempotent", async () => {
    await ensureSeeded();
    await db.species.put(externalOnly);
    await ensureSeeded(); // second seeding on a non-empty bundled catalog
    expect(await speciesRepository.allBundled()).toHaveLength(50);
    expect(await speciesRepository.all()).toHaveLength(51);
  });
});

describe("003: narrow settings patches (data-model §1)", () => {
  const enriched = {
    id: "settings",
    notificationsEnabled: true,
    enrichmentApiKey: "sentinel-not-a-real-credential",
    enrichmentEnabled: true,
    enrichmentStatus: "connected" as const,
    enrichmentStatusAt: "2026-12-10T09:00:00.000Z",
  };

  it("updates one preference and preserves every enrichment field", async () => {
    await db.settings.put(enriched);
    await settingsRepository.update({ notificationsEnabled: false });
    const row = await settingsRepository.get();
    expect(row.notificationsEnabled).toBe(false);
    expect(row.enrichmentApiKey).toBe(enriched.enrichmentApiKey);
    expect(row.enrichmentEnabled).toBe(true);
    expect(row.enrichmentStatus).toBe("connected");
    expect(row.enrichmentStatusAt).toBe(enriched.enrichmentStatusAt);
  });

  it("updates an enrichment field and preserves notification state", async () => {
    await db.settings.put(enriched);
    await settingsRepository.update({ enrichmentEnabled: false });
    const row = await settingsRepository.get();
    expect(row.notificationsEnabled).toBe(true);
    expect(row.enrichmentEnabled).toBe(false);
    expect(row.enrichmentApiKey).toBe(enriched.enrichmentApiKey);
    expect(row.enrichmentStatus).toBe("connected");
  });

  it("writes connection outcomes through a narrow patch", async () => {
    await db.settings.put({
      id: "settings",
      notificationsEnabled: false,
      enrichmentApiKey: "sentinel-not-a-real-credential",
    });
    await settingsRepository.update({
      enrichmentEnabled: true,
      enrichmentStatus: "quota",
      enrichmentStatusAt: "2026-12-10T10:30:00.000Z",
    });
    const row = await settingsRepository.get();
    expect(row.enrichmentEnabled).toBe(true);
    expect(row.enrichmentStatus).toBe("quota");
    expect(row.enrichmentStatusAt).toBe("2026-12-10T10:30:00.000Z");
    expect(row.notificationsEnabled).toBe(false);
  });

  it("creates the settings row with safe defaults when missing", async () => {
    await db.settings.clear();
    await settingsRepository.update({ notificationsEnabled: true });
    const row = await settingsRepository.get();
    expect(row.notificationsEnabled).toBe(true);
    expect(row.enrichmentEnabled).toBe(false);
    expect(await db.settings.count()).toBe(1);
  });
});

describe("003: source-specific cache reads with identity checks (data-model §3)", () => {
  const monstera = "monstera-deliciosa";

  async function seedRows(): Promise<void> {
    await careInfoRepository.upsert({
      id: `${monstera}::bundled`,
      speciesId: monstera,
      sourceId: "bundled",
      sourceName: "brunq bundled catalog",
      sourceUrl: "app://bundled-catalog",
      fetchedAt: "2026-12-08T10:00:00.000Z",
      payload: { tips: ["Wipe leaves monthly."] },
    });
    await careInfoRepository.upsert({
      id: `${monstera}::perenual`,
      speciesId: monstera,
      sourceId: "perenual",
      sourceName: "Perenual",
      sourceUrl: "https://www.perenual.com/",
      fetchedAt: "2026-12-10T09:00:00.000Z",
      externalSpeciesId: 101,
      payload: {
        tips: [],
        speciesDetails: {
          externalId: 101,
          commonName: "Violet Starbloom",
          scientificNames: ["Starbloom violacea"],
        },
        careGuides: [],
      },
    });
  }

  it("reads bundled and Perenual snapshots independently", async () => {
    await seedRows();
    const bundled = await careInfoRepository.bySpeciesAndSource(monstera, "bundled");
    const perenual = await careInfoRepository.bySpeciesAndSource(
      monstera,
      "perenual",
    );
    expect(bundled!.sourceId).toBe("bundled");
    expect(perenual!.sourceId).toBe("perenual");
    expect(perenual!.payload.speciesDetails!.externalId).toBe(101);
    expect(perenual!.payload.careGuides).toEqual([]);
  });

  it("serves a Perenual snapshot only when the identity matches the match", async () => {
    await seedRows();
    const row = await careInfoRepository.perenualSnapshot(monstera, 101);
    expect(row).toBeDefined();
    expect(row!.externalSpeciesId).toBe(101);
    expect(await careInfoRepository.perenualSnapshot(monstera, 202)).toBeUndefined();
  });

  it("deletes only the requested source and keeps the other", async () => {
    await seedRows();
    await careInfoRepository.deleteForSource(monstera, "perenual");
    expect(
      await careInfoRepository.bySpeciesAndSource(monstera, "perenual"),
    ).toBeUndefined();
    expect(
      await careInfoRepository.bySpeciesAndSource(monstera, "bundled"),
    ).toBeDefined();
  });
});

/**
 * 007 UX-07: one transaction for undo — re-anchor the schedule AND remove
 * only the newest same-type log. The cases import the function dynamically so
 * the RED run fails with "undo not implemented" while every 003 case above
 * stays observable.
 */
describe("undoCompletedActivity (007 UX-07)", () => {
  function syncedPlant(overrides: Partial<PlantRow["activities"][number]> = {}): PlantRow {
    return {
      id: "p1",
      speciesId: "monstera-deliciosa",
      displayName: "Big monstera",
      addedAt: "2026-12-01",
      activities: [
        {
          type: "watering",
          intervalDays: 7,
          lastCompletedAt: "2026-12-10",
          nextDueAt: "2026-12-17",
          ...overrides,
        },
      ],
    };
  }

  it("rolls the newest watering back to the previous completion, other types untouched", async () => {
    const { undoCompletedActivity } = await import("../../src/data/repositories");
    await plantsRepository.add(syncedPlant());
    await careLogRepository.add({ id: "w1", plantId: "p1", type: "watering", completedAt: "2026-12-05" });
    await careLogRepository.add({ id: "w2", plantId: "p1", type: "watering", completedAt: "2026-12-10" });
    await careLogRepository.add({ id: "f1", plantId: "p1", type: "fertilizing", completedAt: "2026-12-03" });

    await undoCompletedActivity({ plantId: "p1", type: "watering", addedAt: "2026-12-01" });

    const plant = await plantsRepository.get("p1");
    const watering = plant!.activities.find((a) => a.type === "watering")!;
    expect(watering.lastCompletedAt).toBe("2026-12-05");
    expect(watering.nextDueAt).toBe("2026-12-12"); // 2026-12-05 + current interval 7
    const entries = await careLogRepository.byPlant("p1");
    expect(entries.map((e) => e.id).sort()).toEqual(["f1", "w1"]); // only w2 removed
  });

  it("falls back to the plant start anchor when the undone entry was the first", async () => {
    const { undoCompletedActivity } = await import("../../src/data/repositories");
    await plantsRepository.add(syncedPlant());
    await careLogRepository.add({ id: "w2", plantId: "p1", type: "watering", completedAt: "2026-12-10" });

    await undoCompletedActivity({ plantId: "p1", type: "watering", addedAt: "2026-12-01" });

    const watering = (await plantsRepository.get("p1"))!.activities[0]!;
    expect(watering.lastCompletedAt).toBeNull();
    expect(watering.nextDueAt).toBe("2026-12-08"); // addedAt 2026-12-01 + 7
    expect(await careLogRepository.byPlant("p1")).toEqual([]);
  });

  it("survives an interval adjustment between completion and undo (current interval wins)", async () => {
    const { undoCompletedActivity } = await import("../../src/data/repositories");
    await plantsRepository.add(syncedPlant({ intervalDays: 10, nextDueAt: "2026-12-20" }));
    await careLogRepository.add({ id: "w2", plantId: "p1", type: "watering", completedAt: "2026-12-10" });

    await undoCompletedActivity({ plantId: "p1", type: "watering", addedAt: "2026-12-01" });

    const watering = (await plantsRepository.get("p1"))!.activities[0]!;
    expect(watering.intervalDays).toBe(10);
    expect(watering.nextDueAt).toBe("2026-12-11"); // addedAt 2026-12-01 + current 10
  });

  it("refuses when the newest same-type record no longer matches the live schedule", async () => {
    const { undoCompletedActivity } = await import("../../src/data/repositories");
    // The activity was re-dated (correction) after the completion was logged.
    await plantsRepository.add(syncedPlant({ lastCompletedAt: "2026-12-06", nextDueAt: "2026-12-13" }));
    await careLogRepository.add({ id: "w1", plantId: "p1", type: "watering", completedAt: "2026-12-05" });
    await careLogRepository.add({ id: "w2", plantId: "p1", type: "watering", completedAt: "2026-12-10" });

    await expect(
      undoCompletedActivity({ plantId: "p1", type: "watering", addedAt: "2026-12-01" }),
    ).rejects.toThrow(/no longer matches/i);

    const plant = await plantsRepository.get("p1");
    expect(plant!.activities[0]!.lastCompletedAt).toBe("2026-12-06");
    expect((await careLogRepository.byPlant("p1")).map((e) => e.id).sort()).toEqual(["w1", "w2"]);
  });

  it("same-day double completion removes only the newest record", async () => {
    const { undoCompletedActivity } = await import("../../src/data/repositories");
    await plantsRepository.add(syncedPlant());
    await careLogRepository.add({ id: "c1", plantId: "p1", type: "watering", completedAt: "2026-12-10" });
    await careLogRepository.add({ id: "c2", plantId: "p1", type: "watering", completedAt: "2026-12-10" });

    await undoCompletedActivity({ plantId: "p1", type: "watering", addedAt: "2026-12-01" });

    const entries = await careLogRepository.byPlant("p1");
    expect(entries.map((e) => e.id)).toEqual(["c1"]);
    const watering = (await plantsRepository.get("p1"))!.activities[0]!;
    expect(watering.lastCompletedAt).toBe("2026-12-10");
    expect(watering.nextDueAt).toBe("2026-12-17"); // same day anchor + 7
  });
});
