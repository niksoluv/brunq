import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import {
  db,
  ensureSeeded,
  plantsRepository,
  speciesRepository,
  type PlantRow,
} from "../../src/data/repositories";
import { InfoSection } from "../../src/components/plant-detail/InfoSection";

async function monsteraRow() {
  await ensureSeeded();
  const species = await speciesRepository.get("monstera-deliciosa");
  if (species === undefined) throw new Error("seed catalog missing");
  return species;
}

async function addPlant(withSpecies: boolean): Promise<PlantRow> {
  const row: PlantRow = {
    id: "info-plant",
    speciesId: withSpecies ? "monstera-deliciosa" : null,
    displayName: "Big monstera",
    addedAt: "2026-12-01",
    activities: [],
  };
  await plantsRepository.add(row);
  return row;
}

function setOnline(value: boolean): void {
  Object.defineProperty(window.navigator, "onLine", {
    value,
    configurable: true,
  });
}

beforeEach(async () => {
  await ensureSeeded();
  await db.careInfo.clear();
  await db.plants.clear();
});

afterEach(() => {
  Reflect.deleteProperty(window.navigator, "onLine");
});

describe("InfoSection (US3: FR-008..FR-010)", () => {
  it("shows care info with visible attribution for a catalog species", async () => {
    const species = await monsteraRow();
    const plant = await addPlant(true);
    render(<InfoSection plant={plant} species={species} />);
    expect(await screen.findByText(/Bright, indirect light/)).toBeInTheDocument();
    expect(
      (await screen.findAllByText(/Water thoroughly/i)).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/Source:/i)).toBeInTheDocument();
    expect(screen.getByText(/brunq bundled catalog/i)).toBeInTheDocument();
    expect(screen.getByText(/Fetched:/i)).toBeInTheDocument();
  });

  it("shows cached info plus an offline banner when the device is offline", async () => {
    const species = await monsteraRow();
    const plant = await addPlant(true);
    // Pre-seed cache, then go offline: nothing may silently break.
    await setOnline(false);
    render(<InfoSection plant={plant} species={species} />);
    expect(await screen.findByText(/Offline/i)).toBeInTheDocument();
    expect(await screen.findByText(/Bright, indirect light/)).toBeInTheDocument();
    expect(screen.getByText(/Fetched:/i)).toBeInTheDocument();
  });

  it("shows the species-unknown empty state without pretending species tips", async () => {
    const plant = await addPlant(false);
    render(<InfoSection plant={plant} species={null} />);
    expect(await screen.findByText(/No tips yet/i)).toBeInTheDocument();
  });
});
