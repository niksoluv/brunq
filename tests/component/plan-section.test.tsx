import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { addDays, format, parseISO } from "date-fns";
import { PlanSection } from "../../src/components/plant-detail/PlanSection";
import { AdjustPlanControl } from "../../src/components/plant-detail/AdjustPlanControl";
import {
  careLogRepository,
  db,
  plantsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import { todayISO } from "../../src/domain/schedule";
import type { EnrichmentDiagnosticEvent, EnrichmentDiagnostics } from "../../src/services/enrichment";

const today = todayISO();
const yesterday = format(addDays(parseISO(`${today}T12:00:00`), -1), "yyyy-MM-dd");
const tomorrow = format(addDays(parseISO(`${today}T12:00:00`), 1), "yyyy-MM-dd");

const plant: PlantRow = {
  id: "p1",
  speciesId: "monstera-deliciosa",
  displayName: "Big monstera",
  addedAt: "2026-11-01",
  activities: [
    {
      type: "watering",
      intervalDays: 7,
      lastCompletedAt: null,
      nextDueAt: yesterday, // overdue
    },
    {
      type: "fertilizing",
      intervalDays: 30,
      lastCompletedAt: null,
      nextDueAt: today, // due today
    },
    {
      type: "repotting",
      intervalDays: 540,
      lastCompletedAt: null,
      nextDueAt: tomorrow, // upcoming
    },
  ],
};

const species = {
  id: "monstera-deliciosa",
  commonName: "Monstera",
  botanicalName: "Monstera deliciosa",
  aliases: [],
  careBaseline: { wateringIntervalDays: 7 },
  sourceNote: "test",
};

describe("PlanSection (US1: FR-003/FR-004 display rules)", () => {
  it("lists every activity with its interval and next due date", () => {
    render(<PlanSection plant={plant} species={species} />);
    expect(screen.getByText(/Watering/)).toBeInTheDocument();
    expect(screen.getByText(/Fertilizing/)).toBeInTheDocument();
    expect(screen.getByText(/Repotting/)).toBeInTheDocument();
    expect(screen.getByText(/every 7 days/i)).toBeInTheDocument();
    expect(screen.getByText(/every 30 days/i)).toBeInTheDocument();
    expect(screen.getAllByText(/every 540 days/i).length).toBeGreaterThan(0);
    expect(screen.getByText(new RegExp(yesterday))).toBeInTheDocument();
  });

  it("badges due states: overdue, due today, upcoming", () => {
    render(<PlanSection plant={plant} species={species} />);
    expect(screen.getByText(/Overdue/i)).toBeInTheDocument();
    expect(screen.getByText(/Due today/i)).toBeInTheDocument();
    expect(screen.getByText(/Upcoming/i)).toBeInTheDocument();
  });

  it("labels a species-unknown plant as generic, never species-specific", () => {
    const unknown: PlantRow = { ...plant, speciesId: null };
    render(<PlanSection plant={unknown} species={undefined} />);
    expect(screen.getByText(/Species unknown — generic plan/i)).toBeInTheDocument();
  });

  it("falls back to the generic label when the species slug is missing from the catalog", () => {
    const orphan: PlantRow = { ...plant, speciesId: "no-such-species" };
    render(<PlanSection plant={orphan} species={undefined} />);
    expect(screen.getByText(/Species unknown — generic plan/i)).toBeInTheDocument();
  });
});

/* ------------------------------------------------------------------ */
/* 003 US3 (T032/T040) — manual addition of a missing activity          */
/* ------------------------------------------------------------------ */

const wateredPlant: PlantRow = {
  id: "manual-plant",
  speciesId: "monstera-deliciosa",
  displayName: "Big monstera",
  location: "living room",
  addedAt: "2026-11-01",
  activities: [
    { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-20" },
  ],
};

function activityCollector(): EnrichmentDiagnostics & { events: EnrichmentDiagnosticEvent[] } {
  const events: EnrichmentDiagnosticEvent[] = [];
  const sink = ((event: EnrichmentDiagnosticEvent): void => {
    events.push(event);
  }) as EnrichmentDiagnostics & { events: EnrichmentDiagnosticEvent[] };
  sink.events = events;
  return sink;
}

describe("manual missing activity (003 T040, US3 / FR-017)", () => {
  beforeEach(async () => {
    // The file shares one fake-indexeddb instance across its describes.
    await db.plants.clear();
    await db.careLog.clear();
  });

  it("adds a missing fertilizing activity anchored at the current date", async () => {
    await plantsRepository.add(wateredPlant);
    await careLogRepository.add({
      id: "manual-log",
      plantId: "manual-plant",
      type: "watering",
      completedAt: "2026-12-10",
      note: "existing history",
    });
    const collector = activityCollector();
    render(<AdjustPlanControl plant={wateredPlant} diagnostics={collector} />);
    const user = userEvent.setup();

    await user.selectOptions(screen.getByLabelText(/Add missing activity/i), "fertilizing");
    await user.type(screen.getByLabelText(/Interval for the new activity/i), "30");
    await user.click(screen.getByRole("button", { name: /Add activity/i }));

    const saved = await waitFor(async () => {
      const row = await plantsRepository.get("manual-plant");
      if (row === undefined || row.activities.length < 2) throw new Error("not saved yet");
      return row;
    });
    const fertilizing = saved.activities.find((a) => a.type === "fertilizing")!;
    expect(fertilizing.intervalDays).toBe(30);
    expect(fertilizing.lastCompletedAt).toBeNull();
    // Current-date anchor: next due = today + 30, never the addedAt anchor.
    expect(fertilizing.nextDueAt).toBe(
      format(addDays(parseISO(`${todayISO()}T12:00:00`), 30), "yyyy-MM-dd"),
    );
    // Every existing activity and all history entries are preserved.
    expect(saved.activities.find((a) => a.type === "watering")).toEqual(
      wateredPlant.activities[0],
    );
    expect((await careLogRepository.byPlant("manual-plant"))).toEqual([
      {
        id: "manual-log",
        plantId: "manual-plant",
        type: "watering",
        completedAt: "2026-12-10",
        note: "existing history",
      },
    ]);
    // One sanitized addActivity terminal event with safe species identity.
    expect(collector.events).toHaveLength(1);
    expect(collector.events[0]).toMatchObject({
      operation: "addActivity",
      outcome: "success",
      localSpeciesId: "monstera-deliciosa",
      nextAction: "none",
    });
    // The terminal event carries a FULL ISO datetime (contract, `at`).
    expect(collector.events[0]!.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(JSON.stringify(collector.events)).not.toContain("Big monstera");
    expect(JSON.stringify(collector.events)).not.toContain("living room");
  });

  it("offers only the missing activity types so no duplicate can be added", () => {
    render(<AdjustPlanControl plant={plant} />);
    const picker = screen.getByLabelText(/Add missing activity/i) as HTMLSelectElement;
    const values = Array.from(picker.options).map((option) => option.value);
    // watering is present; fertilizing/repotting exist in the fixture plant —
    // only humidity is missing, so exactly that one is offered.
    expect(values).toEqual(["", "humidity"]);
  });

  it("rejects an empty or invalid interval and changes nothing", async () => {
    await plantsRepository.add(wateredPlant);
    render(<AdjustPlanControl plant={wateredPlant} diagnostics={activityCollector()} />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText(/Add missing activity/i), "fertilizing");
    expect(screen.getByRole("button", { name: /Add activity/i })).toBeDisabled();

    await user.type(screen.getByLabelText(/Interval for the new activity/i), "0");
    expect(screen.getByRole("button", { name: /Add activity/i })).toBeDisabled();
    expect(screen.queryByText(/interval must be a whole number of days/i)).toBeInTheDocument();

    // Nothing was written.
    expect((await plantsRepository.get("manual-plant"))!.activities).toHaveLength(1);
  });
});
