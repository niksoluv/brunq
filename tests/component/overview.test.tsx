import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { addDays, format, parseISO } from "date-fns";
import {
  careLogRepository,
  db,
  plantsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import { todayISO } from "../../src/domain/schedule";
import { OverviewScreen } from "../../src/components/overview/OverviewScreen";

async function freshDb(): Promise<void> {
  await db.plants.clear();
  await db.careLog.clear();
}

const today = todayISO();
const twoDaysAgo = format(addDays(parseISO(`${today}T12:00:00`), -2), "yyyy-MM-dd");
const inThreeDays = format(addDays(parseISO(`${today}T12:00:00`), 3), "yyyy-MM-dd");
const inTenDays = format(addDays(parseISO(`${today}T12:00:00`), 10), "yyyy-MM-dd");

function plantFixture(id: string, name: string, activities: PlantRow["activities"]): PlantRow {
  return {
    id,
    speciesId: "monstera-deliciosa",
    displayName: name,
    addedAt: twoDaysAgo,
    activities,
  };
}

const plants: PlantRow[] = [
  plantFixture("fern-a", "Fern A", [
    { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: twoDaysAgo },
    { type: "fertilizing", intervalDays: 30, lastCompletedAt: null, nextDueAt: today },
    { type: "repotting", intervalDays: 540, lastCompletedAt: null, nextDueAt: inTenDays },
  ]),
  plantFixture("fern-b", "Fern B", [
    { type: "watering", intervalDays: 5, lastCompletedAt: null, nextDueAt: inThreeDays },
  ]),
];

beforeEach(async () => {
  await freshDb();
  for (const plant of plants) {
    await plantsRepository.add(plant);
  }
  window.location.hash = "";
});

describe("OverviewScreen (US2: FR-005, FR-006, FR-007)", () => {
  it("groups due-today, overdue and upcoming across all plants", async () => {
    render(<OverviewScreen />);
    const overdueHeading = await screen.findByRole("heading", { name: /overdue/i });
    expect(
      screen.getByRole("heading", { name: /due today/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /upcoming/i }),
    ).toBeInTheDocument();

    const overdueSection = overdueHeading.closest("section") as HTMLElement;
    expect(
      within(overdueSection).getByText(/Watering · Fern A/),
    ).toBeInTheDocument();

    const todaySection = screen
      .getByRole("heading", { name: /due today/i })
      .closest("section") as HTMLElement;
    expect(
      within(todaySection).getByText(/Fertilizing · Fern A/),
    ).toBeInTheDocument();

    const upcomingSection = screen
      .getByRole("heading", { name: /upcoming/i })
      .closest("section") as HTMLElement;
    expect(
      within(upcomingSection).getByText(/Watering · Fern B/),
    ).toBeInTheDocument();
    expect(
      within(upcomingSection).getByText(/Repotting · Fern A/),
    ).toBeInTheDocument();
  });

  it("keeps overdue items fully visible and distinguished (FR-007)", async () => {
    render(<OverviewScreen />);
    const badge = await screen.findAllByText(/Overdue/i);
    expect(badge.length).toBeGreaterThan(0); // rendered, not swallowed or hidden
    await screen.findByRole("button", { name: /Complete watering for Fern A/i });
  });

  it("completes a task in one action: log entry recorded + next due recalculated (FR-006)", async () => {
    render(<OverviewScreen />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: /Complete fertilizing for Fern A/i,
      }),
    );

    await waitFor(async () => {
      const entries = await careLogRepository.byPlant("fern-a");
      expect(entries).toHaveLength(1);
      expect(entries[0]!.type).toBe("fertilizing");
      expect(entries[0]!.completedAt).toBe(today);

      const plant = await plantsRepository.get("fern-a");
      const fertilizing = plant!.activities.find((a) => a.type === "fertilizing")!;
      expect(fertilizing.lastCompletedAt).toBe(today);
      expect(fertilizing.nextDueAt).toBe(
        format(addDays(parseISO(`${today}T12:00:00`), 30), "yyyy-MM-dd"),
      );
    });
  });

  it("after completion the task leaves the due-today group", async () => {
    render(<OverviewScreen />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: /Complete fertilizing for Fern A/i,
      }),
    );
    // The completed task leaves "due today" and re-appears as upcoming.
    await waitFor(() => {
      const upcomingSection = screen
        .getByRole("heading", { name: /upcoming/i })
        .closest("section") as HTMLElement;
      expect(
        within(upcomingSection).getByText(/Fertilizing · Fern A/),
      ).toBeInTheDocument();
    });
  });

  it("shows a stale overdue backlog in full and clears just the completed task (edge case)", async () => {
    const veryStale = "2026-01-15";
    await plantsRepository.add({
      id: "fern-old",
      speciesId: "monstera-deliciosa",
      displayName: "Fern Old",
      addedAt: veryStale,
      activities: [
        { type: "watering", intervalDays: 7, lastCompletedAt: veryStale, nextDueAt: veryStale },
      ],
    });
    render(<OverviewScreen />);
    const overdueSection = (
      await screen.findByRole("heading", { name: /overdue/i })
    ).closest("section") as HTMLElement;
    // Nothing auto-completed or hidden: both overdue plants are visible.
    expect(
      within(overdueSection).getByText(/Watering · Fern A/),
    ).toBeInTheDocument();
    expect(
      within(overdueSection).getByText(/Watering · Fern Old/),
    ).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(
      within(overdueSection).getByRole("button", {
        name: /Complete watering for Fern Old/i,
      }),
    );
    // Marking one backlog task done clears just that one.
    await waitFor(() => {
      expect(
        within(overdueSection).queryByText(/Watering · Fern Old/),
      ).not.toBeInTheDocument();
      expect(
        within(overdueSection).getByText(/Watering · Fern A/),
      ).toBeInTheDocument();
    });
  });
});
