import { beforeEach, describe, expect, it } from "vitest";
import {
  careInfoRepository,
  db,
  ensureSeeded,
  speciesRepository,
} from "../../src/data/repositories";
import {
  bundledCareInfo,
  getCareInfo,
} from "../../src/services/enrichment";

async function monstera() {
  const species = await speciesRepository.get("monstera-deliciosa");
  if (species === undefined) throw new Error("seed catalog missing");
  return species;
}

beforeEach(async () => {
  await ensureSeeded();
  await db.careInfo.clear();
});

describe("bundledCareInfo adapter (FR-008, FR-009)", () => {
  it("derives water/light/temperature info from the species baseline", async () => {
    const info = await bundledCareInfo(await monstera());
    expect(info).not.toBeNull();
    expect(info!.sourceId).toBe("bundled");
    expect(info!.payload.watering).toBeTruthy();
    expect(info!.payload.light).toMatch(/bright/i);
    expect(info!.payload.temperature).toContain("18");
    expect(info!.payload.tips.length).toBeGreaterThan(0);
  });

  it("carries visible attribution fields", async () => {
    const info = await bundledCareInfo(await monstera());
    expect(info!.sourceName).toMatch(/catalog/i);
    expect(info!.sourceUrl).toBeTruthy();
    expect(info!.fetchedAt).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/,
    );
  });
});

describe("getCareInfo cache-first flow (FR-010)", () => {
  it("writes the first result into the cache under speciesId::sourceId", async () => {
    const species = await monstera();
    await getCareInfo(species);
    const rows = await careInfoRepository.bySpecies(species.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(`${species.id}::bundled`);
    expect(rows[0]!.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("returns the cached row on the next call without recomputation", async () => {
    const species = await monstera();
    const first = await getCareInfo(species);
    const rows = await careInfoRepository.bySpecies(species.id);
    rows[0]!.payload.tips.push("manually-added tip");
    await careInfoRepository.upsert(rows[0]!);

    const second = await getCareInfo(species);
    expect(second.id).toBe(first.id);
    expect(second.payload.tips).toContain("manually-added tip");
  });
});
