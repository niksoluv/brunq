// 007 UX-01 regression — My plants uses the joined species label, never the
// generic one for a plant whose identity exists. Distinct outcomes are
// pinned for: known species / catalog row missing (broken reference) /
// species-unknown plant.
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { addDays, format, parseISO } from "date-fns";
import {
  db,
  ensureSeeded,
  plantsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import { todayISO } from "../../src/domain/schedule";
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

describe("plant list urgent activity (007 UX-13)", () => {
  const today = todayISO();
  const twoDaysAgo = format(addDays(parseISO(`${today}T12:00:00`), -2), "yyyy-MM-dd");
  const inFiveDays = format(addDays(parseISO(`${today}T12:00:00`), 5), "yyyy-MM-dd");

  it("surfaces the most urgent activity across the schedule, not just watering", async () => {
    await plantsRepository.add(
      plant({
        id: "plant-urgent",
        displayName: "Fern urgent",
        activities: [
          { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: inFiveDays },
          { type: "fertilizing", intervalDays: 30, lastCompletedAt: null, nextDueAt: twoDaysAgo },
        ],
      }),
    );
    render(<PlantListScreen />);
    await screen.findByText("Fern urgent");
    // The overdue fertilizing card leads the card's status line…
    expect(
      await screen.findByText(`Fertilizing: ${twoDaysAgo}`),
    ).toBeInTheDocument();
    expect(screen.getByText("Overdue")).toBeInTheDocument();
    // …and the far-future watering is NOT what the card shows.
    expect(
      screen.queryByText(new RegExp(`Watering: ${inFiveDays}`)),
    ).not.toBeInTheDocument();
  });

  it("appends the count of other due-now activities on the same line", async () => {
    await plantsRepository.add(
      plant({
        id: "plant-count",
        displayName: "Fern count",
        activities: [
          { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: inFiveDays },
          { type: "fertilizing", intervalDays: 30, lastCompletedAt: null, nextDueAt: twoDaysAgo },
          { type: "repotting", intervalDays: 540, lastCompletedAt: null, nextDueAt: today },
        ],
      }),
    );
    render(<PlantListScreen />);
    await screen.findByText("Fern count");
    // Winner: fertilizing (overdue). Repotting is due today — counted;
    // watering is 5 days out — not counted. One line, no extra date row.
    expect(
      await screen.findByText(`Fertilizing: ${twoDaysAgo} · 1 more due`),
    ).toBeInTheDocument();
  });

  it("keeps a single-activity card on its one activity without any count", async () => {
    await plantsRepository.add(plant());
    render(<PlantListScreen />);
    expect(await screen.findByText(`Watering: ${farFuture}`)).toBeInTheDocument();
    expect(screen.queryByText(/more due/)).not.toBeInTheDocument();
  });
});
