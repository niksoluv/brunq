// 007 UX-12 — plant detail belongs to the collection: My plants carries the
// active navigation cue (not Today) and the detail surface shows a "← My
// plants" link back into the list.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import {
  db,
  plantsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import App from "../../src/App";
import { DesignProvider } from "../../src/design";

const plant: PlantRow = {
  id: "nav-plant",
  speciesId: "monstera-deliciosa",
  displayName: "Nav fern",
  addedAt: "2026-12-01",
  activities: [
    { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: "2099-01-01" },
  ],
};

beforeEach(async () => {
  await db.plants.clear();
  await db.careLog.clear();
  await db.careInfo.clear();
  await db.species.clear();
});

afterEach(() => {
  window.location.hash = "";
});

async function goToDetail(id: string): Promise<void> {
  window.location.hash = `#/plant/${id}`;
  await waitFor(() => {
    expect(screen.queryByText("Loading plants…")).not.toBeInTheDocument();
  });
}

describe("App navigation location cue (007 UX-12)", () => {
  it("marks My plants active while viewing plant detail", async () => {
    await plantsRepository.add(plant);
    render(
      <DesignProvider>
        <App />
      </DesignProvider>,
    );
    await goToDetail("nav-plant");
    // The live plant reads race the async seed; wait for the breadcrumb.
    await screen.findByRole("navigation", { name: /collection breadcrumb/i });

    const nav = within(screen.getByRole("navigation", { name: /main navigation/i }));
    expect(nav.getByRole("button", { name: "Plants" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(nav.getByRole("button", { name: "Today" })).not.toHaveAttribute("aria-current");
  });

  it("offers the My plants link on the detail surface", async () => {
    await plantsRepository.add(plant);
    render(
      <DesignProvider>
        <App />
      </DesignProvider>,
    );
    await goToDetail("nav-plant");
    const breadcrumb = await screen.findByRole("navigation", {
      name: /collection breadcrumb/i,
    });
    const back = within(breadcrumb).getByRole("link", { name: /my plants/i });
    expect(back).toHaveAttribute("href", "#/plants");
  });
});
