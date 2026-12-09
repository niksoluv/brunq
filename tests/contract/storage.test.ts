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

  it("careLog is insert-only: the repository exposes no update/delete", async () => {
    await plantsRepository.add(plantFixture);
    await careLogRepository.add({
      id: "log1",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-12-05",
      note: "soil was dry",
    });
    // Immutability of history (data-model.md → CareLogEntry.immutability):
    const repo = careLogRepository as Record<string, unknown>;
    expect(repo.update).toBeUndefined();
    expect(repo.delete).toBeUndefined();
    const entries = await careLogRepository.byPlant("p1");
    expect(entries.length).toBe(1);
    expect(entries[0]!.note).toBe("soil was dry");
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
