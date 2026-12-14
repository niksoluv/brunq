import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { addDays, format, parseISO } from "date-fns";
import * as repositories from "../../src/data/repositories";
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
  it("groups due-today, overdue and the 7-day horizon across all plants", async () => {
    render(<OverviewScreen />);
    const overdueHeading = await screen.findByRole("heading", { name: /overdue/i });
    expect(
      screen.getByRole("heading", { name: /due today/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /next 7 days/i }),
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

    // Watering · Fern B (in 3 days) stays in the default horizon…
    const horizonSection = screen
      .getByRole("heading", { name: /next 7 days/i })
      .closest("section") as HTMLElement;
    expect(
      within(horizonSection).getByText(/Watering · Fern B/),
    ).toBeInTheDocument();
    // …while Fern A's 540-day repotting (in 10 days) must not dilute it (007 UX-02).
    expect(
      within(horizonSection).queryByText(/Repotting · Fern A/),
    ).not.toBeInTheDocument();
  });

  it("keeps distant tasks reachable behind the collapsed Later section", async () => {
    render(<OverviewScreen />);
    // Collapsed by default but present: the summary carries the count…
    expect(await screen.findByText("Later (1)")).toBeInTheDocument();
    // …while the task itself only renders inside the details block.
    const details = screen.getByText("Later (1)").closest("details");
    expect(details).not.toBeNull();
    expect(
      within(details as HTMLElement).getByText(/Repotting · Fern A/),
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

  it("moves the completed task to Completed today with its next occurrence (007 UX-02)", async () => {
    render(<OverviewScreen />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: /Complete fertilizing for Fern A/i,
      }),
    );
    // The completed task leaves the action list and becomes today's record,
    // with its next occurrence as secondary text — never re-listed as a task
    // to do again the same day.
    await waitFor(() => {
      const doneSection = screen
        .getByRole("heading", { name: /completed today/i })
        .closest("section") as HTMLElement;
      expect(
        within(doneSection).getByText(/Fertilizing · Fern A/),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(`Next due ${format(addDays(parseISO(`${today}T12:00:00`), 30), "yyyy-MM-dd")}`),
    ).toBeInTheDocument();
    // No further Complete control for the done activity.
    expect(
      screen.queryByRole("button", { name: /Complete fertilizing for Fern A/i }),
    ).not.toBeInTheDocument();
  });

  it("shows a busy state during the write and blocks duplicate submission (007 UX-06)", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const spy = vi
      .spyOn(repositories, "completeCareActivity")
      .mockReturnValueOnce(gate);
    try {
      render(<OverviewScreen />);
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole("button", {
          name: /Complete fertilizing for Fern A/i,
        }),
      );
      const busy = screen.getByRole("button", {
        name: /Complete fertilizing for Fern A/i,
      });
      expect(busy).toBeDisabled();
      expect(within(busy).getByText("Completing…")).toBeInTheDocument();
      // A programmatic second click during the in-flight write must be
      // swallowed by the row guard: no further mock consumption, one write.
      fireEvent.click(busy);

      // The mocked write resolves without touching the DB, so the row stays
      // but returns to an actionable state (busy state cleared, errorless).
      release();
      await waitFor(() => {
        expect(
          screen.getByRole("button", {
            name: /Complete fertilizing for Fern A/i,
          }),
        ).toBeEnabled();
      });
      // Nothing was written while busy: one in-flight write per row.
      expect(spy).toHaveBeenCalledTimes(1);
      expect((await careLogRepository.byPlant("fern-a"))).toHaveLength(0);
    } finally {
      spy.mockRestore();
    }
  });

  it("shows an inline failure state and supports retry (007 UX-06)", async () => {
    const spy = vi
      .spyOn(repositories, "completeCareActivity")
      .mockRejectedValueOnce(new Error("write failed"));
    try {
      render(<OverviewScreen />);
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole("button", {
          name: /Complete fertilizing for Fern A/i,
        }),
      );
      expect(await screen.findByText(/Recording the completion failed/i)).toBeInTheDocument();
      // The row keeps its action and the failure never blocks retry.
      await user.click(
        screen.getByRole("button", { name: /Complete fertilizing for Fern A/i }),
      );
      await waitFor(async () => {
        const entries = await careLogRepository.byPlant("fern-a");
        expect(entries).toHaveLength(1);
        expect(entries[0]!.type).toBe("fertilizing");
      });
    } finally {
      spy.mockRestore();
    }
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

describe("Completion success and undo (007 UX-03 + UX-07)", () => {
  it("confirms the completion with a success notice and restores the schedule on Undo", async () => {
    render(<OverviewScreen />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: /Complete fertilizing for Fern A/i,
      }),
    );
    const nextDue = format(
      addDays(parseISO(`${today}T12:00:00`), 30),
      "yyyy-MM-dd",
    );
    expect(
      await screen.findByText(`Fertilized Fern A · next due ${nextDue}`),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Undo Fertilizing for Fern A" }),
    );

    // The schedule rolls back to "never completed" and the log is empty.
    await waitFor(async () => {
      expect(await careLogRepository.byPlant("fern-a")).toHaveLength(0);
    });
    const fertilizing = (await plantsRepository.get("fern-a"))!.activities.find(
      (a) => a.type === "fertilizing",
    )!;
    expect(fertilizing.lastCompletedAt).toBeNull();
    // Restored to the derived state: anchored on the plant's start date —
    // not the hand-set pre-completion value, which is what the anchor rule
    // defines (007 UX-07).
    expect(fertilizing.nextDueAt).toBe(
      format(addDays(parseISO(`${twoDaysAgo}T12:00:00`), 30), "yyyy-MM-dd"),
    );
    // The notice is gone and the task is back among the actions.
    expect(screen.queryByText(/Fertilized Fern A/)).not.toBeInTheDocument();
    expect(
      await screen.findByRole("button", {
        name: /Complete fertilizing for Fern A/i,
      }),
    ).toBeInTheDocument();
  });

  it("blocks a second undo while the first is in flight", async () => {
    render(<OverviewScreen />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: /Complete fertilizing for Fern A/i,
      }),
    );
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const spy = vi
      .spyOn(repositories, "undoCompletedActivity")
      .mockReturnValueOnce(gate);
    try {
      const undo = await screen.findByRole("button", {
        name: "Undo Fertilizing for Fern A",
      });
      await user.click(undo);
      expect(undo).toBeDisabled();
      expect(within(undo).getByText("Undoing…")).toBeInTheDocument();
      // A programmatic second click during the in-flight undo must be
      // swallowed: no further mock consumption, one call.
      fireEvent.click(undo);
      release();
      await waitFor(() => {
        expect(
          screen.queryByText(/Fertilized Fern A/),
        ).not.toBeInTheDocument();
      });
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });

  it("surfaces an undo failure with retry", async () => {
    render(<OverviewScreen />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: /Complete fertilizing for Fern A/i,
      }),
    );
    const spy = vi
      .spyOn(repositories, "undoCompletedActivity")
      .mockRejectedValueOnce(new Error("disk boom"));
    try {
      await user.click(
        await screen.findByRole("button", {
          name: "Undo Fertilizing for Fern A",
        }),
      );
      expect(
        await screen.findByText(/Could not undo the Fertilizing completion/),
      ).toBeInTheDocument();
      expect(screen.queryByText(/disk boom/)).not.toBeInTheDocument();
      // The completion record is intact for a retry.
      expect(await careLogRepository.byPlant("fern-a")).toHaveLength(1);

      // Retry (the spy was consumed) succeeds with the real repository.
      await user.click(
        await screen.findByRole("button", {
          name: "Undo Fertilizing for Fern A",
        }),
      );
      await waitFor(async () => {
        expect(await careLogRepository.byPlant("fern-a")).toHaveLength(0);
      });
      expect(screen.queryByText(/Could not undo/)).not.toBeInTheDocument();
    } finally {
      spy.mockRestore();
    }
  });
});
