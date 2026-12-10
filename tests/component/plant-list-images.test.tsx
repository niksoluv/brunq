// 005 T011 — plants-list imagery (contracts/plant-imagery-ui.md §3):
// identity-checked thumbnails, the short provider credit, and neutral
// placeholders for missing/unmatched/stale content. Navigation, keyboard
// activation, ordering, badges, and the empty state stay intact.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  careInfoRepository,
  db,
  ensureSeeded,
  plantsRepository,
  type CareInfoRow,
  type PerenualImage,
  type PlantRow,
} from "../../src/data/repositories";
import { PlantListScreen } from "../../src/components/plant-list/PlantListScreen";
import { parseHash } from "../../src/router";

const image: PerenualImage = {
  url: "https://images.invalid/violet-hero.jpg",
  thumbnailUrl: "https://images.invalid/violet-thumb.jpg",
  licenseName: "CC BY-SA 4.0",
  licenseUrl: "https://licenses.invalid/by-sa/4.0",
};

const SELECTED_ID = 2963;

function plant(overrides: Partial<PlantRow> = {}): PlantRow {
  return {
    id: "plant-a",
    speciesId: "monstera-deliciosa",
    displayName: "Big monstera",
    addedAt: "2026-12-01",
    activities: [
      {
        type: "watering",
        intervalDays: 7,
        lastCompletedAt: null,
        nextDueAt: "2099-01-01",
      },
    ],
    ...overrides,
  };
}

async function matchSpecies(selectedId = SELECTED_ID): Promise<void> {
  await db.species.update("monstera-deliciosa", {
    perenual: {
      state: "matched",
      selectedId,
      candidates: [],
      matchedBy: "botanical",
      checkedAt: "2026-12-10T00:00:00.000Z",
    },
  });
}

async function cacheSnapshot(
  externalSpeciesId: number,
  providerImage?: PerenualImage,
): Promise<void> {
  const row: CareInfoRow = {
    id: "monstera-deliciosa::perenual",
    speciesId: "monstera-deliciosa",
    sourceId: "perenual",
    sourceName: "Perenual",
    sourceUrl: "https://www.perenual.com/",
    fetchedAt: "2026-12-10T00:00:00.000Z",
    externalSpeciesId,
    payload: {
      tips: [],
      speciesDetails: {
        externalId: externalSpeciesId,
        commonName: "Monstera",
        scientificNames: ["Monstera deliciosa"],
        ...(providerImage !== undefined ? { image: providerImage } : {}),
      },
      careGuides: [],
    },
  };
  await careInfoRepository.upsert(row);
}

beforeEach(async () => {
  await db.plants.clear();
  await db.careLog.clear();
  await db.careInfo.clear();
  await db.settings.clear();
  await db.species.clear();
  await ensureSeeded();
  window.location.hash = "";
});

afterEach(() => {
  Reflect.deleteProperty(window.navigator, "onLine");
});

describe("PlantListScreen imagery (005 US1)", () => {
  it("shows the identity-checked thumbnail with the plant name and credit", async () => {
    await plantsRepository.add(plant());
    await matchSpecies();
    await cacheSnapshot(SELECTED_ID, image);

    render(<PlantListScreen />);

    const thumbnail = await screen.findByRole("img", { name: "Big monstera" });
    expect(thumbnail).toHaveAttribute("src", image.thumbnailUrl);
    expect(thumbnail.dataset["imageState"]).toBe("image");
    expect(screen.getByText("Photo: Perenual")).toBeInTheDocument();
  });

  it("shows the placeholder and no credit without a confirmed match", async () => {
    await plantsRepository.add(plant());
    await db.species.update("monstera-deliciosa", {
      perenual: {
        state: "none",
        candidates: [],
        checkedAt: "2026-12-10T00:00:00.000Z",
      },
    });
    await cacheSnapshot(SELECTED_ID, image); // content must stay hidden

    render(<PlantListScreen />);

    const placeholder = await screen.findByRole("img", {
      name: /Big monstera — no photo available/,
    });
    expect(placeholder.dataset["imageState"]).toBe("placeholder");
    expect(document.querySelector("img")).toBeNull(); // no image request
    expect(screen.queryByText("Photo: Perenual")).not.toBeInTheDocument();
  });

  it("shows the placeholder when a match has no cached snapshot", async () => {
    await plantsRepository.add(plant());
    await matchSpecies();

    render(<PlantListScreen />);

    expect(
      (await screen.findByRole("img", { name: /no photo available/ })).dataset[
        "imageState"
      ],
    ).toBe("placeholder");
    expect(document.querySelector("img")).toBeNull();
    expect(screen.queryByText("Photo: Perenual")).not.toBeInTheDocument();
  });

  it("never shows a snapshot cached for a previous external identity", async () => {
    await plantsRepository.add(plant());
    await matchSpecies(SELECTED_ID);
    await cacheSnapshot(1111, image); // stale identity

    render(<PlantListScreen />);

    expect(
      (await screen.findByRole("img", { name: /no photo available/ })).dataset[
        "imageState"
      ],
    ).toBe("placeholder");
    expect(document.querySelector("img")).toBeNull();
    expect(screen.queryByText("Photo: Perenual")).not.toBeInTheDocument();
  });

  it("shows the placeholder when the cached details carry no image", async () => {
    await plantsRepository.add(plant());
    await matchSpecies();
    await cacheSnapshot(SELECTED_ID);

    render(<PlantListScreen />);

    expect(
      (await screen.findByRole("img", { name: /no photo available/ })).dataset[
        "imageState"
      ],
    ).toBe("placeholder");
    expect(document.querySelector("img")).toBeNull();
    expect(screen.queryByText("Photo: Perenual")).not.toBeInTheDocument();
  });

  it("still opens the plant on click and Enter", async () => {
    await plantsRepository.add(plant());
    await matchSpecies();
    await cacheSnapshot(SELECTED_ID, image);
    render(<PlantListScreen />);
    const user = userEvent.setup();

    const card = await screen.findByRole("button", { name: "Open Big monstera" });
    await user.click(card);
    expect(parseHash(window.location.hash)).toEqual({
      name: "plant",
      plantId: "plant-a",
    });

    window.location.hash = "";
    fireEvent.keyDown(card, { key: "Enter" });
    expect(parseHash(window.location.hash)).toEqual({
      name: "plant",
      plantId: "plant-a",
    });
  });

  it("keeps the species-less visible title but uses a species-based alt", async () => {
    await plantsRepository.add(plant({ displayName: undefined }));
    await matchSpecies();
    await cacheSnapshot(SELECTED_ID, image);

    const { unmount } = render(<PlantListScreen />);
    // FR-013: visible text is unchanged even though a species is known.
    expect(await screen.findByText("Unnamed plant")).toBeInTheDocument();
    // FR-004: the image still identifies the plant via its species name.
    const thumbnail = screen.getByRole("img", { name: "Monstera" });
    expect(thumbnail).toHaveAttribute("src", image.thumbnailUrl);
    unmount();

    await db.careInfo.clear();
    render(<PlantListScreen />);
    expect(
      (await screen.findByRole("img", {
        name: "Monstera — no photo available",
      })).dataset["imageState"],
    ).toBe("placeholder");
  });

  it("keeps a cached thumbnail visible while the device is offline", async () => {
    await plantsRepository.add(plant());
    await matchSpecies();
    await cacheSnapshot(SELECTED_ID, image);
    Object.defineProperty(window.navigator, "onLine", {
      value: false,
      configurable: true,
    });

    render(<PlantListScreen />);

    const thumbnail = await screen.findByRole("img", { name: "Big monstera" });
    expect(thumbnail).toHaveAttribute("src", image.thumbnailUrl);
    expect(screen.getByText("Photo: Perenual")).toBeInTheDocument();
  });

  it("keeps existing ordering, badges, and the empty state", async () => {
    await plantsRepository.add(plant());
    await plantsRepository.add(
      plant({
        id: "plant-b",
        displayName: "Second monstera",
        addedAt: "2026-12-02",
        activities: [],
      }),
    );
    await matchSpecies();

    const { unmount } = render(<PlantListScreen />);
    const first = await screen.findByText("Big monstera");
    const second = screen.getByText("Second monstera");
    expect(
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText("Upcoming")).toBeInTheDocument();
    unmount();

    await db.plants.clear();
    render(<PlantListScreen />);
    expect(await screen.findByText("No plants yet.")).toBeInTheDocument();
  });
});
