// Follow-up (user request): history entries can now be corrected or removed
// from the plant page. These tests drive the editable HistorySection.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HistorySection } from "../../src/components/plant-detail/HistorySection";
import {
  careLogRepository,
  db,
  type CareLogRow,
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
        name: "Delete Watering entry from 2026-11-20",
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
        name: "Delete Watering entry from 2026-11-20",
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
        name: "Delete Watering entry from 2026-11-20",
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
