// 004 US3 tests (contracts/plant-detail-ui.md §1, §3, §4): the restyled page
// composition, both color schemes, and regression guards for the untouched
// FR-009 flows (edit, delete confirmation, plan adjustment, insert-only
// history).
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@mui/material/styles";
import {
  careLogRepository,
  db,
  ensureSeeded,
  plantsRepository,
  settingsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import { PlantDetailScreen } from "../../src/components/plant-detail/PlantDetailScreen";
import { designTheme } from "../../src/design";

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
    {
      type: "fertilizing",
      intervalDays: 30,
      lastCompletedAt: null,
      nextDueAt: "2099-01-15",
    },
  ],
};

async function seedPlant(): Promise<void> {
  await plantsRepository.add(plant);
  await careLogRepository.add({
    id: "log1",
    plantId: "fern-a",
    type: "watering",
    completedAt: "2026-11-20",
    note: "soil was dry",
  });
}

beforeEach(async () => {
  await db.plants.clear();
  await db.careLog.clear();
  await db.careInfo.clear();
  await db.settings.clear();
  await db.species.clear();
  await ensureSeeded();
});

describe("PlantDetailScreen composition (US3: contracts §1)", () => {
  it("opens with the schedule card and keeps the remaining sections in order", async () => {
    await seedPlant();
    render(<PlantDetailScreen plantId="fern-a" />);
    await screen.findByText("Fern A");
    // The species live query resolves on a later tick; wait for it so the
    // sections that depend on species knowledge are mounted.
    await screen.findByText("Monstera deliciosa");

    const regions = screen
      .getAllByRole("region")
      .map((region) => region.getAttribute("aria-label"));
    // The identity + schedule card is the page's leading element.
    expect(regions[0]).toBe("Care plan");
    expect(regions).toEqual(
      expect.arrayContaining([
        "Care plan",
        "Manage plant",
        "Care information",
        "Adjust plan",
        "Care history",
      ]),
    );
    const index = (label: string): number => regions.indexOf(label);
    expect(index("Care plan")).toBeLessThan(index("Manage plant"));
    expect(index("Manage plant")).toBeLessThan(index("Care information"));
    expect(index("Care information")).toBeLessThan(index("Adjust plan"));
    expect(index("Adjust plan")).toBeLessThan(index("Care history"));

    // The page title renders exactly once, inside the leading card.
    const titles = document.querySelectorAll('[data-variant="screenTitle"]');
    expect(titles).toHaveLength(1);
    const card = screen.getByRole("region", { name: "Care plan" });
    expect(within(card).getByText("Fern A")).toBeInTheDocument();
    expect(within(card).getByText("Monstera deliciosa")).toBeInTheDocument();

    // Edit/delete affordances remain on the page.
    const manage = screen.getByRole("region", { name: "Manage plant" });
    expect(within(manage).getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(
      within(manage).getByRole("button", { name: /Delete plant/ }),
    ).toBeInTheDocument();
  });

  it("presents enrichment controls through the shared design atoms", async () => {
    await seedPlant();
    // A resolved no-match state shows the explicit retry control.
    await db.species.update("monstera-deliciosa", {
      perenual: {
        state: "none",
        candidates: [],
        checkedAt: "2026-12-01T00:00:00.000Z",
      },
    });
    await settingsRepository.update({ enrichmentEnabled: true });
    render(<PlantDetailScreen plantId="fern-a" />);

    const retry = await screen.findByRole("button", {
      name: /Try matching again/i,
    });
    // Treatment-only restyle: the control is the design-layer Button atom.
    expect(retry).toHaveClass("MuiButton-root");
  });

  it.each(["light", "dark"] as const)(
    "renders the whole page in the %s color scheme",
    async (mode) => {
      await seedPlant();
      render(
        <ThemeProvider theme={designTheme} defaultMode={mode}>
          <PlantDetailScreen plantId="fern-a" />
        </ThemeProvider>,
      );
      expect(await screen.findByText("Fern A")).toBeInTheDocument();
      expect(await screen.findByText("Monstera deliciosa")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Complete Watering for Fern A" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Complete Fertilizing for Fern A" }),
      ).toBeInTheDocument();
    },
  );
});

describe("PlantDetailScreen FR-009 regression guards (US3, contracts §3/§4)", () => {
  it("keeps the edit journey (open, change, save) working", async () => {
    await seedPlant();
    render(<PlantDetailScreen plantId="fern-a" />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Edit" }));

    const name = await screen.findByLabelText("Plant name");
    await user.clear(name);
    await user.type(name, "Fern Prime");
    await user.click(screen.getByRole("button", { name: /Save changes/i }));

    await waitFor(async () => {
      expect((await plantsRepository.get("fern-a"))!.displayName).toBe(
        "Fern Prime",
      );
    });
  });

  it("still guards deletion behind the confirmation dialog", async () => {
    await seedPlant();
    render(<PlantDetailScreen plantId="fern-a" />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /Delete plant/i }));

    expect(screen.getByTestId("confirm-dialog")).toBeInTheDocument();
    // Nothing is removed before the explicit confirmation.
    expect(await plantsRepository.get("fern-a")).toBeDefined();
  });

  it("rejects out-of-range interval adjustments (0 and 366)", async () => {
    await seedPlant();
    render(<PlantDetailScreen plantId="fern-a" />);
    const user = userEvent.setup();
    const interval = await screen.findByLabelText("Watering interval (days)");
    const apply = screen.getAllByRole("button", { name: "Apply" })[0]!;

    await user.clear(interval);
    await user.type(interval, "0");
    expect(apply).toBeDisabled();

    await user.clear(interval);
    await user.type(interval, "366");
    expect(apply).toBeDisabled();

    await user.clear(interval);
    await user.type(interval, "10");
    expect(apply).toBeEnabled();
  });

  it("offers explicit edit/delete affordances on history entries", async () => {
    await seedPlant();
    render(<PlantDetailScreen plantId="fern-a" />);

    expect(await screen.findByText(/soil was dry/)).toBeInTheDocument();
    expect(
      await screen.findByRole("button", {
        name: "Edit Watering entry from 2026-11-20",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Delete Watering entry from 2026-11-20",
      }),
    ).toBeInTheDocument();
    expect(await careLogRepository.byPlant("fern-a")).toHaveLength(1);
  });
});
