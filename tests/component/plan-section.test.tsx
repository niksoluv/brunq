import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { addDays, format, parseISO } from "date-fns";
import { PlanSection } from "../../src/components/plant-detail/PlanSection";
import type { PlantRow } from "../../src/data/repositories";
import { todayISO } from "../../src/domain/schedule";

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
