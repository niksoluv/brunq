// 004 US1 tests (contracts/plant-detail-ui.md §2, data-model.md §Presentation
// mapping): the leading ScheduleCard's identity header and schedule rows.
// US2 appends the action-rail behaviour below the US1 describes.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { addDays, format, parseISO } from "date-fns";
import { ScheduleCard } from "../../src/components/plant-detail/ScheduleCard";
import {
  careLogRepository,
  completeCareActivity,
  db,
  plantsRepository,
  type PlantRow,
  type SpeciesRow,
} from "../../src/data/repositories";
import { todayISO } from "../../src/domain/schedule";
import { ACTIVITY_LABEL } from "../../src/components/shared/labels";
import { ACTIVITY_DATE_COLOR } from "../../src/design";

const today = todayISO();
const yesterday = format(addDays(parseISO(`${today}T12:00:00`), -1), "yyyy-MM-dd");
const tomorrow = format(addDays(parseISO(`${today}T12:00:00`), 1), "yyyy-MM-dd");

const plant: PlantRow = {
  id: "p1",
  speciesId: "monstera-deliciosa",
  displayName: "Big monstera",
  location: "living room",
  addedAt: "2026-11-01",
  activities: [
    {
      type: "watering",
      intervalDays: 7,
      lastCompletedAt: "2026-11-20",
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

const species: SpeciesRow = {
  id: "monstera-deliciosa",
  commonName: "Monstera",
  botanicalName: "Monstera deliciosa",
  aliases: [],
  careBaseline: { wateringIntervalDays: 7 },
  sourceNote: "test",
};

beforeEach(async () => {
  await db.plants.clear();
  await db.careLog.clear();
});

describe("ScheduleCard identity header (US1: FR-001)", () => {
  it("shows the display name as heading with the botanical name as secondary text", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    expect(screen.getByText("Big monstera")).toBeInTheDocument();
    expect(screen.getByText("Monstera deliciosa")).toBeInTheDocument();
    expect(screen.getByText(/Location: living room/)).toBeInTheDocument();
  });

  it("omits the scientific line for an unknown species but keeps the generic note", () => {
    const unknown: PlantRow = { ...plant, speciesId: null };
    render(<ScheduleCard plant={unknown} species={undefined} />);
    expect(screen.getByText("Big monstera")).toBeInTheDocument();
    expect(screen.queryByText("Monstera deliciosa")).not.toBeInTheDocument();
    expect(screen.getByText(/Species unknown — generic plan/)).toBeInTheDocument();
  });

  it("labels a catalog-missing species as generic without inventing a scientific line", () => {
    const orphan: PlantRow = { ...plant, speciesId: "no-such-species" };
    render(<ScheduleCard plant={orphan} species={undefined} />);
    expect(screen.getByText(/Species unknown — generic plan/)).toBeInTheDocument();
    expect(screen.getByText(/missing from the catalog/)).toBeInTheDocument();
    expect(screen.queryByText("Monstera deliciosa")).not.toBeInTheDocument();
  });

  it("falls back to the unnamed-plant label when no name or species exists", () => {
    render(
      <ScheduleCard
        plant={{ ...plant, displayName: undefined, speciesId: null }}
        species={undefined}
      />,
    );
    expect(screen.getByText("Unnamed plant")).toBeInTheDocument();
  });
});

describe("ScheduleCard schedule rows (US1: FR-002..FR-004)", () => {
  it("renders one row per activity in array order with visible labels", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    const labels = screen
      .getAllByText(/^(Watering|Fertilizing|Repotting)$/)
      .map((element) => element.textContent);
    expect(labels).toEqual(["Watering", "Fertilizing", "Repotting"]);
    // Kept information from the read-only plan view (contract §2 row 3).
    expect(screen.getByText(/Every 7 days/)).toBeInTheDocument();
    expect(screen.getByText(/Every 30 days/)).toBeInTheDocument();
    expect(screen.getByText(/Every 540 days/)).toBeInTheDocument();
    expect(screen.getByText(/Last completed: 2026-11-20/)).toBeInTheDocument();
  });

  it("keeps the due-state pill as the non-color emphasis cue", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    expect(screen.getByText("Overdue").dataset["status"]).toBe("overdue");
    expect(screen.getByText("Due today").dataset["status"]).toBe("due_today");
    expect(screen.getByText("Upcoming").dataset["status"]).toBe("upcoming");
  });

  it("colors each next-due date by activity type with a stable hook", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    const expected: ReadonlyArray<readonly [string, keyof typeof ACTIVITY_DATE_COLOR]> = [
      [yesterday, "watering"],
      [today, "fertilizing"],
      [tomorrow, "repotting"],
    ];
    for (const [date, type] of expected) {
      const value = screen.getByText(date);
      expect(value.dataset["activity"]).toBe(type);
      expect(value.dataset["color"]).toBe(ACTIVITY_DATE_COLOR[type]);
    }
  });
});

describe("ScheduleCard action rail (US2: FR-005..FR-008)", () => {
  it("offers one accessible action per activity, ordered with the rows", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    // Completion actions only; editable rows also expose an "Edit" control.
    const buttons = screen.getAllByRole("button", { name: /^Complete / });
    expect(buttons).toHaveLength(plant.activities.length);
    const labels = screen.getAllByText(/^(Watering|Fertilizing|Repotting)$/);
    plant.activities.forEach((activity, index) => {
      const button = buttons[index]!;
      expect(button).toHaveAccessibleName(
        `Complete ${ACTIVITY_LABEL[activity.type]} for Big monstera`,
      );
      // The row label precedes its action button in document order.
      expect(
        labels[index]!.compareDocumentPosition(button) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  it("completes one activity for today through the real repository", async () => {
    await plantsRepository.add(plant);
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Complete Watering for Big monstera" }),
    );

    const expectedNextDue = format(
      addDays(parseISO(`${today}T12:00:00`), 7),
      "yyyy-MM-dd",
    );
    await waitFor(async () => {
      const saved = await plantsRepository.get("p1");
      const watering = saved!.activities.find((a) => a.type === "watering")!;
      expect(watering.lastCompletedAt).toBe(today);
      expect(watering.nextDueAt).toBe(expectedNextDue);
    });

    const saved = (await plantsRepository.get("p1"))!;
    // Every other activity and all intervals are untouched.
    expect(saved.activities.find((a) => a.type === "fertilizing")).toEqual(
      plant.activities[1],
    );
    expect(saved.activities.find((a) => a.type === "repotting")).toEqual(
      plant.activities[2],
    );
    expect(
      saved.activities.find((a) => a.type === "watering")!.intervalDays,
    ).toBe(7);

    // One history row appended with today's completion.
    const history = await careLogRepository.byPlant("p1");
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      plantId: "p1",
      type: "watering",
      completedAt: today,
    });
  });

  it("disables only the tapped action while its completion is in flight", async () => {
    let resolveCompletion!: () => void;
    const pending = new Promise<void>((resolve) => {
      resolveCompletion = resolve;
    });
    const complete: typeof completeCareActivity = vi.fn(() => pending);
    render(<ScheduleCard plant={plant} species={species} complete={complete} />);
    const user = userEvent.setup();
    const buttons = screen.getAllByRole("button");

    await user.click(buttons[0]!);
    expect(buttons[0]).toBeDisabled();
    expect(buttons[0]).toHaveAttribute("data-busy", "true");
    expect(buttons[1]).toBeEnabled();
    expect(buttons[2]).toBeEnabled();

    // A second tap on the same action is a no-op while in flight (disabled).
    expect(complete).toHaveBeenCalledTimes(1);
    expect(buttons[0]).toBeDisabled();

    resolveCompletion();
    await waitFor(() => expect(buttons[0]).toBeEnabled());
    expect(buttons[0]).not.toHaveAttribute("data-busy");
  });

  it("shows a specific message, keeps the schedule, and allows retry on failure", async () => {
    const complete: typeof completeCareActivity = vi.fn(() =>
      Promise.reject(new Error("EACCES: /dev/secret path")),
    );
    render(<ScheduleCard plant={plant} species={species} complete={complete} />);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Complete Watering for Big monstera" }),
    );

    expect(
      await screen.findByText(/Could not record the Watering completion/),
    ).toBeInTheDocument();
    // Raw failure text never reaches the page.
    expect(screen.queryByText(/EACCES/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\/dev\/secret/)).not.toBeInTheDocument();
    // Pre-tap schedule intact and the action is retryable.
    expect(screen.getByText(yesterday)).toBeInTheDocument();
    expect(screen.getByText(today)).toBeInTheDocument();
    expect(screen.getByText(tomorrow)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Complete Watering for Big monstera" }),
    ).toBeEnabled();
  });

  it("clears the failure message after a successful retry", async () => {
    let calls = 0;
    const complete: typeof completeCareActivity = async () => {
      calls += 1;
      if (calls === 1) throw new Error("transient write failure");
    };
    render(<ScheduleCard plant={plant} species={species} complete={complete} />);
    const user = userEvent.setup();
    const button = screen.getByRole("button", {
      name: "Complete Watering for Big monstera",
    });

    await user.click(button);
    expect(
      await screen.findByText(/Could not record the Watering completion/),
    ).toBeInTheDocument();

    await user.click(button);
    await waitFor(() =>
      expect(
        screen.queryByText(/Could not record the Watering completion/),
      ).not.toBeInTheDocument(),
    );
  });
});

// Follow-up (user request): correct a watering/fertilizing entry — interval,
// next-due date, and last-completed date — inline on the leading card.
describe("ScheduleCard inline entry editing (watering/fertilizing)", () => {
  const openWateringEditor = async (): Promise<void> => {
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Edit Watering for Big monstera" }),
    );
  };

  it("offers editing only on watering and fertilizing rows", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    expect(
      screen.getByRole("button", { name: "Edit Watering for Big monstera" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Edit Fertilizing for Big monstera" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Edit Repotting for/ }),
    ).not.toBeInTheDocument();
  });

  it("saves interval, next due date, and last completed date for one activity only", async () => {
    await plantsRepository.add(plant);
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await openWateringEditor();

    await user.clear(screen.getByLabelText("Watering entry interval (days)"));
    await user.type(screen.getByLabelText("Watering entry interval (days)"), "10");
    await user.clear(screen.getByLabelText("Watering entry next due date"));
    await user.type(screen.getByLabelText("Watering entry next due date"), "2026-12-31");
    await user.clear(screen.getByLabelText("Watering entry last completed date"));
    await user.type(
      screen.getByLabelText("Watering entry last completed date"),
      "2026-12-01",
    );
    await user.click(screen.getByRole("button", { name: "Save Watering changes" }));

    await waitFor(async () => {
      const saved = await plantsRepository.get("p1");
      const watering = saved!.activities.find((a) => a.type === "watering")!;
      expect(watering.intervalDays).toBe(10);
      expect(watering.nextDueAt).toBe("2026-12-31");
      expect(watering.lastCompletedAt).toBe("2026-12-01");
    });
    const saved = (await plantsRepository.get("p1"))!;
    expect(saved.activities.find((a) => a.type === "fertilizing")).toEqual(
      plant.activities[1],
    );
    expect(saved.activities.find((a) => a.type === "repotting")).toEqual(
      plant.activities[2],
    );
    // The inline form closes after a successful save.
    expect(
      screen.queryByRole("button", { name: "Save Watering changes" }),
    ).not.toBeInTheDocument();
  });

  it("clears last completed when the field is left blank", async () => {
    await plantsRepository.add(plant);
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await openWateringEditor();
    await user.clear(screen.getByLabelText("Watering entry last completed date"));
    await user.click(screen.getByRole("button", { name: "Save Watering changes" }));

    await waitFor(async () => {
      const saved = await plantsRepository.get("p1");
      expect(
        saved!.activities.find((a) => a.type === "watering")!.lastCompletedAt,
      ).toBeNull();
    });
  });

  it("blocks saving invalid intervals and dates", async () => {
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await openWateringEditor();
    const save = screen.getByRole("button", { name: "Save Watering changes" });
    const interval = screen.getByLabelText("Watering entry interval (days)");
    const nextDue = screen.getByLabelText("Watering entry next due date");
    const lastCompleted = screen.getByLabelText("Watering entry last completed date");

    await user.clear(interval);
    await user.type(interval, "0");
    expect(save).toBeDisabled();
    await user.clear(interval);
    await user.type(interval, "366");
    expect(save).toBeDisabled();
    await user.clear(interval);
    await user.type(interval, "7");
    expect(save).toBeEnabled();

    await user.clear(nextDue);
    await user.type(nextDue, "2026-02-30");
    expect(save).toBeDisabled();
    await user.clear(nextDue);
    await user.type(nextDue, "2026-12-31");
    expect(save).toBeEnabled();

    await user.clear(lastCompleted);
    await user.type(lastCompleted, "2026-13-01");
    expect(save).toBeDisabled();
    await user.clear(lastCompleted);
    expect(save).toBeEnabled(); // blank last-completed is allowed
  });

  it("cancel discards the drafts and writes nothing", async () => {
    await plantsRepository.add(plant);
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await openWateringEditor();
    await user.clear(screen.getByLabelText("Watering entry interval (days)"));
    await user.type(screen.getByLabelText("Watering entry interval (days)"), "99");
    await user.click(
      screen.getByRole("button", { name: "Cancel Watering edit" }),
    );

    expect(
      screen.queryByRole("button", { name: "Save Watering changes" }),
    ).not.toBeInTheDocument();
    expect(await plantsRepository.get("p1")).toEqual(plant);
  });

  it("shows a specific message and keeps the form open when saving fails", async () => {
    const save = vi.fn(() =>
      Promise.reject(new Error("quota exceeded at /var/db")),
    );
    render(<ScheduleCard plant={plant} species={species} save={save} />);
    const user = userEvent.setup();
    await openWateringEditor();
    await user.click(screen.getByRole("button", { name: "Save Watering changes" }));

    expect(
      await screen.findByText(/Could not save the Watering changes/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/quota exceeded/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\/var\/db/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save Watering changes" }),
    ).toBeEnabled();
  });
});
