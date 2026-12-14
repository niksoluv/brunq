// 007 UX-01 regression — My plants uses the joined species label, never the
// generic one for a plant whose identity exists. Distinct outcomes are
// pinned for: known species / catalog row missing (broken reference) /
// species-unknown plant.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  db,
  ensureSeeded,
  plantsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import { PlantListScreen } from "../../src/components/plant-list/PlantListScreen";
import { GENERIC_SPECIES_LABEL } from "../../src/components/shared/labels";

const farFuture = "2099-01-01";

function plant(overrides: Partial<PlantRow> = {}): PlantRow {
  return {
    id: "plant-known",
    speciesId: "monstera-deliciosa",
    displayName: "Big monstera",
    addedAt: "2026-12-01",
    activities: [
      { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: farFuture },
    ],
    ...overrides,
  };
}

beforeEach(async () => {
  await db.plants.clear();
  await db.careLog.clear();
  await db.careInfo.clear();
  await db.species.clear();
  await ensureSeeded();
  window.location.hash = "";
});

describe("plant list species labels (007 UX-01)", () => {
  it("labels a plant with a known catalog species by that species", async () => {
    await plantsRepository.add(plant());
    render(<PlantListScreen />);
    expect(
      await screen.findByText("Monstera (Monstera deliciosa)"),
    ).toBeInTheDocument();
    expect(screen.queryByText(GENERIC_SPECIES_LABEL)).not.toBeInTheDocument();
  });

  it("keeps the generic label when the catalog row genuinely disappeared", async () => {
    // The plant still points at the species id, but the row is gone: the
    // read model yields no species, so the generic label is honest.
    await plantsRepository.add(plant({ id: "plant-broken", displayName: "Fern X" }));
    await db.species.delete("monstera-deliciosa");
    render(<PlantListScreen />);
    expect(await screen.findByText(GENERIC_SPECIES_LABEL)).toBeInTheDocument();
    expect(screen.queryByText(/Monstera \(Monstera/)).not.toBeInTheDocument();
  });

  it("keeps the generic label for a species-unknown plant", async () => {
    await plantsRepository.add(
      plant({ id: "plant-generic", speciesId: null, displayName: "Mystery fern" }),
    );
    render(<PlantListScreen />);
    expect(await screen.findByText(GENERIC_SPECIES_LABEL)).toBeInTheDocument();
  });
});
