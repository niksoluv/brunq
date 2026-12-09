import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Dexie from "dexie";
import { db, ensureSeeded, plantsRepository } from "../../src/data/repositories";
import { AddPlantScreen } from "../../src/components/add-plant/AddPlantScreen";
import { parseHash } from "../../src/router";

async function freshDb(): Promise<void> {
  db.close();
  await Dexie.delete("brunq-plant-care");
  await db.open();
  await ensureSeeded();
}

beforeEach(async () => {
  await freshDb();
  window.location.hash = "";
});

describe("AddPlantScreen (US1: FR-001, FR-002, FR-003)", () => {
  it("shows species suggestions while typing", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "monstera");
    await waitFor(() => {
      expect(screen.getByText(/Swiss Cheese Vine/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Monstera deliciosa/)).toBeInTheDocument();
  });

  it("saves a plant with a derived watering plan, no manual schedule config", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "monstera delicio");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: /Monstera/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("option", { name: /Monstera/i }));

    // Nickname + location are optional (data-model Plant.displayName/location)
    await user.click(screen.getByRole("button", { name: /Save plant/i }));

    await waitFor(async () => {
      const plants = await plantsRepository.list();
      expect(plants).toHaveLength(1);
      const saved = plants[0]!;
      expect(saved.speciesId).toBe("monstera-deliciosa");
      expect(saved.addedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const watering = saved.activities.find((a) => a.type === "watering")!;
      expect(watering.intervalDays).toBe(7); // species baseline, not user-set
      expect(saved.activities.length).toBeGreaterThanOrEqual(1);
    });
  });

  it("stores the optional nickname and location the user typed", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "pothos");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: /Pothos/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("option", { name: /Pothos/i }));
    await user.type(screen.getByLabelText("Name"), "Kitchen pothos");
    await user.type(screen.getByLabelText("Location"), "kitchen shelf");
    await user.click(screen.getByRole("button", { name: /Save plant/i }));

    await waitFor(async () => {
      const plants = await plantsRepository.list();
      expect(plants).toHaveLength(1);
      expect(plants[0]!.displayName).toBe("Kitchen pothos");
      expect(plants[0]!.location).toBe("kitchen shelf");
    });
  });

  it("enforces the 60-character limit on name and location", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "pothos");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: /Pothos/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("option", { name: /Pothos/i }));
    const name = screen.getByLabelText("Name");
    const location = screen.getByLabelText("Location");
    expect(name).toHaveAttribute("maxlength", "60");
    expect(location).toHaveAttribute("maxlength", "60");
  });

  it("tracks two plants of one species independently (US1 acceptance 3)", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();

    for (const nickname of ["First", "Second"]) {
      await user.type(screen.getByLabelText("Search species"), "snake plant");
      await waitFor(() => {
        expect(
          screen.getByRole("option", { name: /^Snake Plant —/i }),
        ).toBeInTheDocument();
      });
      await user.click(
        screen.getByRole("option", { name: /^Snake Plant —/i }),
      );
      await user.type(screen.getByLabelText("Name"), nickname);
      await user.click(screen.getByRole("button", { name: /Save plant/i }));
      await waitFor(async () => {
        expect((await plantsRepository.list()).length).toBe(
          nickname === "First" ? 1 : 2,
        );
      });
      // After the first save the screen shows the saved banner; start over.
      if (nickname === "First") {
        expect(parseHash(window.location.hash).name).toBe("plant");
        window.location.hash = "/add";
        await user.click(
          await screen.findByRole("button", { name: /Add another plant/i }),
        );
        await waitFor(() => {
          expect(screen.getByLabelText("Search species")).toBeInTheDocument();
        });
      }
    }
    const plants = await plantsRepository.list();
    expect(plants.map((p) => p.speciesId)).toEqual([
      "dracaena-trifasciata",
      "dracaena-trifasciata",
    ]);
    // Each carries its own (equal) plan and its own nickname.
    expect(plants[0]!.id).not.toBe(plants[1]!.id);
  });

  it("supports adding an unknown species with the generic fallback plan", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: /without species knowledge/i }),
    );
    await user.type(screen.getByLabelText("Name"), "Mystery Fern");
    await user.click(screen.getByRole("button", { name: /Save plant/i }));

    await waitFor(async () => {
      const plants = await plantsRepository.list();
      expect(plants).toHaveLength(1);
      const saved = plants[0]!;
      expect(saved.speciesId).toBeNull();
      // Generic conservative plan is clearly water-first and not per-species.
      const watering = saved.activities.find((a) => a.type === "watering")!;
      expect(watering.intervalDays).toBe(14);
    });
    expect(screen.getByText(/Species unknown/i)).toBeInTheDocument();
  });

  it("navigates to the plant detail page after saving (US1 acceptance 4)", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "zz");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: /ZZ Plant/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("option", { name: /ZZ Plant/i }));
    await user.click(screen.getByRole("button", { name: /Save plant/i }));
    await waitFor(() => {
      expect(parseHash(window.location.hash).name).toBe("plant");
    });
  });
});
