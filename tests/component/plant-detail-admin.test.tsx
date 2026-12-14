import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  careLogRepository,
  db,
  ensureSeeded,
  plantsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import { PlantDetailScreen } from "../../src/components/plant-detail/PlantDetailScreen";

beforeEach(async () => {
  await db.plants.clear();
  await db.careLog.clear();
  await db.careInfo.clear();
  await ensureSeeded();
});

const plant: PlantRow = {
  id: "fern-a",
  speciesId: "monstera-deliciosa",
  displayName: "Fern A",
  location: "living room",
  addedAt: "2026-11-01",
  activities: [
    {
      type: "watering",
      intervalDays: 7,
      lastCompletedAt: "2026-11-20",
      nextDueAt: "2099-01-01",
    },
  ],
};

async function seed(): Promise<void> {
  await plantsRepository.add(plant);
  await careLogRepository.add({
    id: "log1",
    plantId: "fern-a",
    type: "watering",
    completedAt: "2026-11-20",
    note: "soil was dry",
  });
}

describe("PlantDetailScreen admin (US4: FR-011, FR-012, FR-015)", () => {
  it("adjusting the interval changes future due dates only (domain §6)", async () => {
    await seed();
    render(<PlantDetailScreen plantId="fern-a" />);
    const user = userEvent.setup();
    // The routine interval editor lives on the card (007 UX-04).
    await user.click(
      await screen.findByRole("button", { name: /Edit Watering for/i }),
    );
    const input = await screen.findByLabelText("Watering entry interval (days)");
    await user.clear(input);
    await user.type(input, "10");
    await user.click(screen.getByRole("button", { name: "Save Watering changes" }));

    await waitFor(async () => {
      const updated = await plantsRepository.get("fern-a");
      const watering = updated!.activities.find((a) => a.type === "watering")!;
      expect(watering.intervalDays).toBe(10);
      // Anchor rule: last completed 2026-11-20 + 10 = 2026-11-30 (FR-011 future-only)
      expect(watering.nextDueAt).toBe("2026-11-30");
      expect(watering.lastCompletedAt).toBe("2026-11-20");
    });
    await waitFor(async () => {
      const entries = await careLogRepository.byPlant("fern-a");
      expect(entries).toHaveLength(1); // history untouched
    });
  });

  it("shows the full history with explicit correction affordances (FR-012)", async () => {
    await seed();
    render(<PlantDetailScreen plantId="fern-a" />);
    expect(await screen.findByText(/History/)).toBeInTheDocument();
    expect(await screen.findByText(/soil was dry/)).toBeInTheDocument();
    // The date legitimately appears in the plan row AND the history entry.
    expect(
      (await screen.findAllByText(/2026-11-20/)).length,
    ).toBeGreaterThanOrEqual(1);
    // 004 follow-up: corrections are explicit controls on each entry.
    expect(
      await screen.findByRole("button", {
        name: "Edit Watering entry from 2026-11-20",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Delete Watering record from 2026-11-20",
      }),
    ).toBeInTheDocument();
    expect((await careLogRepository.byPlant("fern-a")).length).toBe(1);
  });

  it("edits optional plant details (data-model Plant.displayName/location)", async () => {
    await seed();
    render(<PlantDetailScreen plantId="fern-a" />);
    await userEvent.setup().click(await screen.findByRole("button", { name: /^Edit$/ }));
    const name = await screen.findByLabelText("Plant name");
    const location = await screen.findByLabelText("Plant location");
    expect(name).toHaveAttribute("maxlength", "60");
    expect(location).toHaveAttribute("maxlength", "60");
    const user = userEvent.setup();
    await user.clear(name);
    await user.type(name, "Fern Prime");
    await user.clear(location);
    await user.type(location, "hallway");
    await user.click(screen.getByRole("button", { name: /Save changes/i }));

    await waitFor(async () => {
      const updated = await plantsRepository.get("fern-a");
      expect(updated!.displayName).toBe("Fern Prime");
      expect(updated!.location).toBe("hallway");
    });
  });

  it("deletes only after explicit confirmation and cascades history (FR-015)", async () => {
    await seed();
    render(<PlantDetailScreen plantId="fern-a" />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Delete plant/i }));

    // Confirmation dialog blocks the destructive action.
    const dialog = screen.getByTestId("confirm-dialog");
    expect(dialog).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Yes, delete/i }));

    await waitFor(async () => {
      expect(await plantsRepository.get("fern-a")).toBeUndefined();
      expect(await careLogRepository.byPlant("fern-a")).toEqual([]);
    });
  });

  it("cancel on the delete dialog removes nothing", async () => {
    await seed();
    render(<PlantDetailScreen plantId="fern-a" />);
    await userEvent.setup().click(await screen.findByRole("button", { name: /Delete plant/i }));
    const dialog = screen.getByTestId("confirm-dialog");
    const buttons = dialog.querySelectorAll("button");
    const cancel = Array.from(buttons).find((b) => b.textContent === "Cancel")!;
    await userEvent.setup().click(cancel);
    await waitFor(async () => {
      expect(await plantsRepository.get("fern-a")).toBeDefined();
      expect((await careLogRepository.byPlant("fern-a")).length).toBe(1);
    });
  });
});
