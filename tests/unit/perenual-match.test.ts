// 005 refactor: one shared rule for "confirmed match → identity-checked
// provider image", used by the plants list, the plant detail screen, and the
// care-info section. Pure derivation + one repository-backed read wrapper.
import { beforeEach, describe, expect, it } from "vitest";
import {
  confirmedExternalId,
  identityCheckedImage,
  loadPerenualImage,
} from "../../src/services/perenual-match";
import {
  careInfoRepository,
  db,
  type CareInfoRow,
  type PerenualImage,
  type SpeciesRow,
} from "../../src/data/repositories";

const image: PerenualImage = {
  url: "https://www.perenual.com/storage/species_image/2963/regular.jpg",
  thumbnailUrl: "https://www.perenual.com/storage/species_image/2963/thumb.jpg",
  licenseName: "Attribution-ShareAlike License",
  licenseUrl: "https://creativecommons.org/licenses/by-sa/2.0/",
};

function species(overrides: Partial<SpeciesRow> = {}): SpeciesRow {
  return {
    id: "monstera-deliciosa",
    commonName: "Monstera",
    botanicalName: "Monstera deliciosa",
    aliases: [],
    careBaseline: { wateringIntervalDays: 7 },
    sourceNote: "test",
    ...overrides,
  };
}

function snapshot(overrides: Partial<CareInfoRow> = {}): CareInfoRow {
  return {
    id: "monstera-deliciosa::perenual",
    speciesId: "monstera-deliciosa",
    sourceId: "perenual",
    sourceName: "Perenual",
    sourceUrl: "https://www.perenual.com/",
    fetchedAt: "2026-12-10T10:00:00.000Z",
    externalSpeciesId: 2963,
    payload: {
      tips: [],
      speciesDetails: {
        externalId: 2963,
        commonName: "Monstera",
        scientificNames: ["Monstera deliciosa"],
        image,
      },
      careGuides: [],
    },
    ...overrides,
  };
}

beforeEach(async () => {
  await db.careInfo.clear();
});

describe("confirmedExternalId (005 identity rule)", () => {
  it("returns the selected id only for a matched species with a numeric id", () => {
    const matched = species({
      perenual: {
        state: "matched",
        selectedId: 2963,
        candidates: [],
        checkedAt: "2026-12-10T10:00:00.000Z",
      },
    });
    expect(confirmedExternalId(matched)).toBe(2963);
  });

  it("returns null for unresolved states and malformed matches", () => {
    expect(confirmedExternalId(undefined)).toBeNull();
    expect(confirmedExternalId(null)).toBeNull();
    expect(confirmedExternalId(species())).toBeNull();
    expect(
      confirmedExternalId(
        species({
          perenual: {
            state: "none",
            candidates: [],
            checkedAt: "2026-12-10T10:00:00.000Z",
          },
        }),
      ),
    ).toBeNull();
    expect(
      confirmedExternalId(
        species({
          perenual: {
            state: "needsSelection",
            candidates: [],
            checkedAt: "2026-12-10T10:00:00.000Z",
          },
        }),
      ),
    ).toBeNull();
    expect(
      confirmedExternalId(
        species({
          perenual: {
            state: "matched",
            // corrupt persisted record: matched without a usable id
            candidates: [],
            checkedAt: "2026-12-10T10:00:00.000Z",
          },
        }),
      ),
    ).toBeNull();
  });
});

describe("identityCheckedImage (render-time identity guard)", () => {
  it("returns the image only when the snapshot belongs to the selected identity", () => {
    expect(identityCheckedImage(snapshot(), 2963)).toEqual(image);
  });

  it("never returns an image stored for a different identity", () => {
    expect(identityCheckedImage(snapshot(), 4000)).toBeUndefined();
  });

  it("returns undefined for missing snapshots, ids, or images", () => {
    expect(identityCheckedImage(null, 2963)).toBeUndefined();
    expect(identityCheckedImage(undefined, 2963)).toBeUndefined();
    expect(identityCheckedImage(snapshot(), null)).toBeUndefined();
    expect(
      identityCheckedImage(
        snapshot({
          payload: {
            tips: [],
            speciesDetails: {
              externalId: 2963,
              commonName: "Monstera",
              scientificNames: ["Monstera deliciosa"],
            },
          },
        }),
        2963,
      ),
    ).toBeUndefined();
  });
});

describe("loadPerenualImage (cached read wrapper)", () => {
  it("reads the identity-checked cached image for a confirmed match", async () => {
    await careInfoRepository.upsert(snapshot());
    const matched = species({
      perenual: {
        state: "matched",
        selectedId: 2963,
        candidates: [],
        checkedAt: "2026-12-10T10:00:00.000Z",
      },
    });
    expect(await loadPerenualImage(matched)).toEqual(image);
  });

  it("returns undefined when there is no confirmed match or no snapshot", async () => {
    expect(await loadPerenualImage(species())).toBeUndefined();
    expect(await loadPerenualImage(undefined)).toBeUndefined();

    const matched = species({
      perenual: {
        state: "matched",
        selectedId: 2963,
        candidates: [],
        checkedAt: "2026-12-10T10:00:00.000Z",
      },
    });
    expect(await loadPerenualImage(matched)).toBeUndefined();
  });

  it("returns undefined when the cached snapshot is for another identity", async () => {
    await careInfoRepository.upsert(snapshot({ externalSpeciesId: 2963 }));
    const matched = species({
      perenual: {
        state: "matched",
        selectedId: 4000,
        candidates: [],
        checkedAt: "2026-12-10T10:00:00.000Z",
      },
    });
    expect(await loadPerenualImage(matched)).toBeUndefined();
  });
});
