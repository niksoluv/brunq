// Follow-up (user request): history entries can now be corrected or removed
// from the plant page. These tests drive the editable HistorySection.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HistorySection } from "../../src/components/plant-detail/HistorySection";
import {
  careLogRepository,
  db,
  plantsRepository,
  type CareLogRow,
  type PlantRow,
} from "../../src/data/repositories";

const entry: CareLogRow = {
  id: "l1",
  plantId: "p1",
  type: "watering",
  completedAt: "2026-11-20",
  note: "soil was dry",
};

beforeEach(async () => {
  await db.careLog.clear();
});

describe("HistorySection editing (follow-up request)", () => {
  it("lists each entry with edit and delete affordances", async () => {
    await careLogRepository.add(entry);
    render(<HistorySection plantId="p1" />);
    expect(await screen.findByText("2026-11-20")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Edit Watering entry from 2026-11-20" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Delete Watering record from 2026-11-20",
      }),
    ).toBeInTheDocument();
  });

  it("edits the completion date and note through the repository", async () => {
    await careLogRepository.add(entry);
    render(<HistorySection plantId="p1" />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Edit Watering entry from 2026-11-20",
      }),
    );

    const date = screen.getByLabelText("Completion date");
    const note = screen.getByLabelText("Note");
    expect(note).toHaveAttribute("maxlength", "500");
    await user.clear(date);
    await user.type(date, "2026-11-25");
    await user.clear(note);
    await user.type(note, "moved to the shade");
    await user.click(screen.getByRole("button", { name: "Save history entry" }));

    await waitFor(async () => {
      expect(await careLogRepository.byPlant("p1")).toEqual([
        {
          id: "l1",
          plantId: "p1",
          type: "watering",
          completedAt: "2026-11-25",
          note: "moved to the shade",
        },
      ]);
    });
    expect(
      screen.queryByRole("button", { name: "Save history entry" }),
    ).not.toBeInTheDocument();
  });

  it("removes the note when the note field is blanked out", async () => {
    await careLogRepository.add(entry);
    render(<HistorySection plantId="p1" />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Edit Watering entry from 2026-11-20",
      }),
    );
    await user.clear(screen.getByLabelText("Note"));
    await user.click(screen.getByRole("button", { name: "Save history entry" }));

    await waitFor(async () => {
      const rows = await careLogRepository.byPlant("p1");
      expect(rows).toHaveLength(1);
      expect("note" in rows[0]!).toBe(false);
    });
  });

  it("blocks saving an impossible completion date", async () => {
    await careLogRepository.add(entry);
    render(<HistorySection plantId="p1" />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Edit Watering entry from 2026-11-20",
      }),
    );
    const date = screen.getByLabelText("Completion date");
    const save = screen.getByRole("button", { name: "Save history entry" });

    await user.clear(date);
    await user.type(date, "2026-02-30");
    expect(save).toBeDisabled();
    await user.clear(date);
    await user.type(date, "2026-12-01");
    expect(save).toBeEnabled();
  });

  it("deletes only after explicit confirmation", async () => {
    await careLogRepository.add(entry);
    render(<HistorySection plantId="p1" />);
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole("button", {
        name: "Delete Watering record from 2026-11-20",
      }),
    );
    const dialog = screen.getByTestId("confirm-dialog");
    expect(dialog).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByTestId("confirm-dialog")).not.toBeInTheDocument(),
    );
    expect(await careLogRepository.byPlant("p1")).toHaveLength(1);

    await user.click(
      screen.getByRole("button", {
        name: "Delete Watering record from 2026-11-20",
      }),
    );
    await user.click(
      within(screen.getByTestId("confirm-dialog")).getByRole("button", {
        name: "Yes, delete",
      }),
    );
    await waitFor(async () => {
      expect(await careLogRepository.byPlant("p1")).toEqual([]);
    });
  });

  it("shows a specific message when saving fails", async () => {
    await careLogRepository.add(entry);
    const save = vi.fn(() => Promise.reject(new Error("disk error at /var/db")));
    render(<HistorySection plantId="p1" save={save} />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Edit Watering entry from 2026-11-20",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Save history entry" }));

    expect(
      await screen.findByText(/Could not save the history change/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/disk error/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\/var\/db/)).not.toBeInTheDocument();
  });
});

describe("History undo completion vs delete record (007 UX-07)", () => {
  const plantFixture: PlantRow = {
    id: "p1",
    speciesId: "monstera-deliciosa",
    displayName: "Big monstera",
    addedAt: "2026-11-01",
    activities: [
      {
        type: "watering",
        intervalDays: 7,
        lastCompletedAt: "2026-11-20",
        nextDueAt: "2026-11-27",
      },
      {
        type: "fertilizing",
        intervalDays: 30,
        lastCompletedAt: null,
        nextDueAt: "2026-12-01",
      },
    ],
  };

  /** l-new is the newest watering record and matches the live schedule. */
  async function seedHistory(): Promise<void> {
    await careLogRepository.add({
      id: "l-last",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-11-10",
    });
    await careLogRepository.add({
      id: "l-new",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-11-20",
      note: "soil was dry",
    });
    // The fertilizing record cannot match: the activity was never completed.
    await careLogRepository.add({
      id: "l-fer",
      plantId: "p1",
      type: "fertilizing",
      completedAt: "2025-11-05",
    });
  }

  beforeEach(async () => {
    await db.plants.clear();
    await plantsRepository.add(plantFixture);
  });

  it("offers Undo only on the newest entry that still matches the live schedule", async () => {
    await seedHistory();
    render(<HistorySection plantId="p1" />);
    expect(
      await screen.findByRole("button", {
        name: "Undo Watering completion from 2026-11-20",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "Undo Watering completion from 2026-11-10",
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "Undo Fertilizing completion from 2025-11-05",
      }),
    ).not.toBeInTheDocument();
  });

  it("undoes with explicit confirmation: record removed, schedule re-anchored", async () => {
    await seedHistory();
    render(<HistorySection plantId="p1" />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Undo Watering completion from 2026-11-20",
      }),
    );
    const dialog = screen.getByTestId("confirm-dialog");
    expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    // The user is told exactly what the undo costs, including the note.
    expect(within(dialog).getByText(/Undo this watering\?/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/soil was dry/)).toBeInTheDocument();
    expect(within(dialog).getByText(/deleted too/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Yes, undo" }));

    await waitFor(async () => {
      const entries = await careLogRepository.byPlant("p1");
      // Only the undone watering record disappears; everything else stays.
      expect(entries.map((e) => e.id)).toEqual(["l-last", "l-fer"]);
    });
    const watering = (await plantsRepository.get("p1"))!.activities.find(
      (a) => a.type === "watering",
    )!;
    expect(watering.lastCompletedAt).toBe("2026-11-10");
    expect(watering.nextDueAt).toBe("2026-11-17");
    await waitFor(() =>
      expect(screen.queryByTestId("confirm-dialog")).not.toBeInTheDocument(),
    );
  });

  it("names the deletion accurately and keeps the schedule unchanged", async () => {
    await seedHistory();
    render(<HistorySection plantId="p1" />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Delete Watering record from 2026-11-20",
      }),
    );
    const dialog = screen.getByTestId("confirm-dialog");
    expect(
      within(dialog).getByText(/Delete this history record\?/),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/does not change the current schedule/),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Yes, delete" }));

    await waitFor(async () => {
      const entries = await careLogRepository.byPlant("p1");
      expect(entries.map((e) => e.id)).toEqual(["l-last", "l-fer"]);
    });
    // A record deletion is NOT an undo: the schedule is untouched.
    const watering = (await plantsRepository.get("p1"))!.activities.find(
      (a) => a.type === "watering",
    )!;
    expect(watering.lastCompletedAt).toBe("2026-11-20");
    expect(watering.nextDueAt).toBe("2026-11-27");
  });

  it("shows a specific message when undo fails", async () => {
    await seedHistory();
    const undo = vi.fn(() => Promise.reject(new Error("disk boom")));
    render(<HistorySection plantId="p1" undo={undo} />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: "Undo Watering completion from 2026-11-20",
      }),
    );
    await user.click(
      within(screen.getByTestId("confirm-dialog")).getByRole("button", {
        name: "Yes, undo",
      }),
    );

    expect(
      await screen.findByText(/Could not undo the completion/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/disk boom/)).not.toBeInTheDocument();
    expect(
      (await careLogRepository.byPlant("p1")).map((e) => e.id),
    ).toContain("l-new");
  });
});
