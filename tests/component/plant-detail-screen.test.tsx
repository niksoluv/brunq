// 004 US3 tests (contracts/plant-detail-ui.md §1, §3, §4): the restyled page
// composition, both color schemes, and regression guards for the untouched
// FR-009 flows (edit, delete confirmation, plan adjustment, insert-only
// history).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeProvider } from "@mui/material/styles";
import {
  careInfoRepository,
  careLogRepository,
  db,
  ensureSeeded,
  plantsRepository,
  settingsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import { PlantDetailScreen } from "../../src/components/plant-detail/PlantDetailScreen";
import { designSchemes, designTheme } from "../../src/design";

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
        "Correct schedule",
        "Care history",
      ]),
    );
    const index = (label: string): number => regions.indexOf(label);
    expect(index("Care plan")).toBeLessThan(index("Manage plant"));
    expect(index("Manage plant")).toBeLessThan(index("Care information"));
    expect(index("Care information")).toBeLessThan(index("Correct schedule"));
    expect(index("Correct schedule")).toBeLessThan(index("Care history"));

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

    // The live-query chain can run slow under full-suite parallel load, so
    // this test waits longer rather than flaking (007 stabilization). It
    // only asserts presence, so the generous budget is safe.
    const retry = await waitFor(
      () => screen.getByRole("button", { name: /Try matching again/i }),
      { timeout: 8000 },
    );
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

/* ------------------------------------------------------------------ */
/* 005 T024 — whole-page imagery in both schemes                       */
/* ------------------------------------------------------------------ */

async function seedCachedImage(): Promise<void> {
  await db.species.update("monstera-deliciosa", {
    perenual: {
      state: "matched",
      selectedId: 2963,
      candidates: [],
      matchedBy: "botanical",
      checkedAt: "2026-12-10T00:00:00.000Z",
    },
  });
  await careInfoRepository.upsert({
    id: "monstera-deliciosa::perenual",
    speciesId: "monstera-deliciosa",
    sourceId: "perenual",
    sourceName: "Perenual",
    sourceUrl: "https://www.perenual.com/",
    fetchedAt: "2026-12-10T00:00:00.000Z",
    externalSpeciesId: 2963,
    payload: {
      tips: [],
      speciesDetails: {
        externalId: 2963,
        commonName: "Monstera",
        scientificNames: ["Monstera deliciosa"],
        image: {
          url: "https://images.invalid/fern-hero.jpg",
          thumbnailUrl: "https://images.invalid/fern-thumb.jpg",
          licenseName: "CC BY-SA 4.0",
          licenseUrl: "https://licenses.invalid/by-sa/4.0",
        },
      },
      careGuides: [],
    },
  });
}

describe("PlantDetailScreen provider imagery (005 US2/US3)", () => {
  it.each(["light", "dark"] as const)(
    "shows the cached hero, credit, and provider link in the %s scheme",
    async (mode) => {
      await seedPlant();
      await seedCachedImage();
      render(
        <ThemeProvider theme={designTheme} defaultMode={mode}>
          <PlantDetailScreen plantId="fern-a" />
        </ThemeProvider>,
      );

      const hero = await screen.findByRole(
        "img",
        { name: "Fern A" },
        { timeout: 3000 },
      );
      expect(hero).toHaveAttribute("src", "https://images.invalid/fern-hero.jpg");
      expect(hero.dataset["imageState"]).toBe("image");
      expect(await screen.findByText(/Photo: Perenual/)).toBeInTheDocument();

      const license = screen.getByRole("link", {
        name: "CC BY-SA 4.0 (opens in a new tab)",
      });
      expect(license.dataset["licenseUrl"]).toBe(
        "https://licenses.invalid/by-sa/4.0",
      );

      const providerLink = screen.getByRole("link", {
        name: "View on Perenual (opens in a new tab)",
      });
      expect(providerLink).toHaveAttribute(
        "href",
        "https://perenual.com/plant-species-database-search-finder/species/2963",
      );
      expect(providerLink).toHaveAttribute("target", "_blank");
      // The schedule card's rows are still present below the header.
      expect(
        screen.getByRole("button", { name: "Complete Watering for Fern A" }),
      ).toBeInTheDocument();
    },
  );

  it("never shows a snapshot stored under a previous identity", async () => {
    await seedPlant();
    await seedCachedImage();
    // A changed confirmed match hides the old identity's image immediately;
    // the provider page link follows the new confirmed identity.
    await db.species.update("monstera-deliciosa", {
      perenual: {
        state: "matched",
        selectedId: 4000,
        candidates: [],
        matchedBy: "user",
        checkedAt: "2026-12-10T01:00:00.000Z",
      },
    });
    render(<PlantDetailScreen plantId="fern-a" />);

    // Wait for the species read so the assertion is about the new identity.
    expect(
      await screen.findByRole("link", { name: /View on Perenual/ }),
    ).toHaveAttribute(
      "href",
      "https://perenual.com/plant-species-database-search-finder/species/4000",
    );
    expect(
      screen.getByRole("img", { name: /Fern A — no photo available/ }).dataset[
        "imageState"
      ],
    ).toBe("placeholder");
    expect(document.querySelector("img")).toBeNull();
    expect(screen.queryByText(/Photo: Perenual/)).not.toBeInTheDocument();
  });

  it("drops the previous identity's image when the confirmed match changes after mount", async () => {
    await seedPlant();
    await seedCachedImage();
    render(<PlantDetailScreen plantId="fern-a" />);
    expect(
      await screen.findByRole("img", { name: "Fern A" }, { timeout: 3000 }),
    ).toHaveAttribute("src", "https://images.invalid/fern-hero.jpg");

    // Hold the NEW identity's snapshot read open so the previous (now stale)
    // snapshot result would remain rendered; the guard must suppress it.
    const originalSnapshot = careInfoRepository.perenualSnapshot;
    let releaseNewIdentity!: () => void;
    const held = new Promise<void>((resolve) => {
      releaseNewIdentity = resolve;
    });
    const spy = vi
      .spyOn(careInfoRepository, "perenualSnapshot")
      .mockImplementation(async (speciesId, externalId) => {
        if (externalId === 4000) await held;
        return originalSnapshot.call(careInfoRepository, speciesId, externalId);
      });

    try {
      await db.species.update("monstera-deliciosa", {
        perenual: {
          state: "matched",
          selectedId: 4000,
          candidates: [],
          matchedBy: "user",
          checkedAt: "2026-12-11T00:00:00.000Z",
        },
      });

      await waitFor(() => {
        // In the same state that shows the NEW match's link, the OLD image and
        // credit must already be gone (no mixed-identity DOM).
        expect(
          screen.getByRole("link", { name: /View on Perenual/ }),
        ).toHaveAttribute(
          "href",
          "https://perenual.com/plant-species-database-search-finder/species/4000",
        );
        expect(document.querySelector("img")).toBeNull();
        expect(screen.queryByText(/Photo: Perenual/)).not.toBeInTheDocument();
      });
    } finally {
      releaseNewIdentity();
      spy.mockRestore();
      // Let the released read settle before the test ends.
      await waitFor(() =>
        expect(screen.getByRole("img", { name: /no photo available/ })).toBeInTheDocument(),
      );
    }
  });

  it("clears the image, credit, and link when the match is cleared after mount", async () => {
    await seedPlant();
    await seedCachedImage();
    render(<PlantDetailScreen plantId="fern-a" />);
    expect(
      await screen.findByRole("img", { name: "Fern A" }, { timeout: 3000 }),
    ).toHaveAttribute("src", "https://images.invalid/fern-hero.jpg");

    await db.species.update("monstera-deliciosa", {
      perenual: {
        state: "none",
        candidates: [],
        checkedAt: "2026-12-11T00:00:00.000Z",
      },
    });

    await waitFor(() => {
      expect(
        screen.queryByRole("link", { name: /View on Perenual/ }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("img", { name: /Fern A — no photo available/ }).dataset[
          "imageState"
        ],
      ).toBe("placeholder");
      expect(document.querySelector("img")).toBeNull();
      expect(screen.queryByText(/Photo: Perenual/)).not.toBeInTheDocument();
    });
  });

  it("introduces no new palette values (both existing schemes unchanged)", () => {
    expect(designSchemes.light.palette).toEqual({
      primary: { main: "#2f6f3e", dark: "#24572f" },
      error: { main: "#a33a2a" },
      warning: { main: "#8a6d1f" },
      info: { main: "#31597a" },
      background: { default: "#f6f8f4", paper: "#ffffff" },
      text: { primary: "#22331f", secondary: "#5d6b55" },
      divider: "#dfe7d8",
    });
    expect(designSchemes.dark.palette).toEqual({
      primary: { main: "#6fbf7d", dark: "#8fd49c" },
      error: { main: "#e28d7d" },
      warning: { main: "#d9bd6c" },
      info: { main: "#7ba7cc" },
      background: { default: "#17211a", paper: "#1f2b23" },
      text: { primary: "#e8efe6", secondary: "#9fb09a" },
      divider: "#37503c",
    });
  });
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

  it("rejects out-of-range interval adjustments (0 and 366) in the routine editor", async () => {
    await seedPlant();
    render(<PlantDetailScreen plantId="fern-a" />);
    const user = userEvent.setup();
    // The routine interval editor lives on the card (007 UX-04).
    await user.click(
      await screen.findByRole("button", { name: /Edit Watering for/i }),
    );
    const interval = await screen.findByLabelText(
      "Watering entry interval (days)",
    );
    const save = screen.getByRole("button", { name: "Save Watering changes" });

    await user.clear(interval);
    await user.type(interval, "0");
    expect(save).toBeDisabled();

    await user.clear(interval);
    await user.type(interval, "366");
    expect(save).toBeDisabled();

    await user.clear(interval);
    await user.type(interval, "10");
    expect(save).toBeEnabled();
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
        name: "Delete Watering record from 2026-11-20",
      }),
    ).toBeInTheDocument();
    expect(await careLogRepository.byPlant("fern-a")).toHaveLength(1);
  });
});
