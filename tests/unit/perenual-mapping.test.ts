/**
 * Pure Perenual mapping/matching unit tests (003 T011).
 * All inputs are the synthetic fixtures in tests/fixtures/perenual.ts —
 * no network, no storage, no credential (the sentinel never appears here
 * because the pure layer never sees a credential).
 */
import { describe, expect, it } from "vitest";
import {
  careGuideWateringIntervalDays,
  exactWateringIntervalDays,
  findExternalDuplicate,
  mapDefaultImage,
  mapSpeciesDetails,
  normalizeBotanical,
  parseCareGuidePage,
  parseSpeciesListPage,
  proposalForDetails,
  resolveBotanicalMatch,
  wateringIntervalFromText,
  type BotanicalMatchOutcome,
  type LocalSpeciesIdentity,
} from "../../src/services/perenual-mapping";
import {
  benchmarkValueEmpty,
  benchmarkExactDays,
  benchmarkOtherUnit,
  benchmarkProse,
  benchmarkRangeDays,
  benchmarkValueAboveRange,
  benchmarkValueNonInteger,
  benchmarkValueZero,
  careGuideEmpty,
  careGuideEmptyDescription,
  careGuideMissingId,
  careGuideMissingPagination,
  careGuideMissingType,
  careGuideNullData,
  careGuidePageOne,
  careGuidePageTwo,
  careGuideWrongSpeciesItem,
  speciesDetailsBadId,
  speciesDetailsFull,
  speciesDetailsMinimal,
  speciesDetailsMultiName,
  speciesDetailsNoScientificName,
  speciesDetailsNonObject,
  speciesDetailsRangeBenchmark,
  speciesDetailsWrongId,
  speciesListBadItemId,
  speciesListDataNotArray,
  speciesListEmpty,
  speciesListEmptyCommonName,
  speciesListMissingPagination,
  speciesListNoScientificName,
  speciesListNonObjectItem,
  speciesListNonStringScientificName,
  speciesListPageOne,
  speciesListPageTwo,
  speciesListZeroItemId,
} from "../fixtures/perenual";

describe("parseSpeciesListPage (data-model §2 ExternalSpeciesSummary)", () => {
  it("maps page-one items with pagination metadata", () => {
    const page = parseSpeciesListPage(speciesListPageOne);
    expect(page.currentPage).toBe(1);
    expect(page.lastPage).toBe(2);
    expect(page.total).toBe(4);
    expect(page.results).toHaveLength(3);
    expect(page.results[0]).toEqual({
      id: 101,
      commonName: "Violet Starbloom",
      scientificNames: ["Starbloom violacea"],
      otherNames: ["Star Bloom", "Purple Starbloom"],
    });
    expect(page.results[1]!.otherNames).toEqual([]); // provider null → []
    expect(page.results[2]!.otherNames).toEqual([]); // provider [] as-is
    expect(page.results[2]!.scientificNames).toEqual([
      "Sunlace cuprea",
      "Sunlace minor",
    ]);
  });

  it("maps the declared second page independently", () => {
    const page = parseSpeciesListPage(speciesListPageTwo);
    expect(page.currentPage).toBe(2);
    expect(page.results).toEqual([
      {
        id: 201,
        commonName: "Amber Thornwood",
        scientificNames: ["Thornwood ambar"],
        otherNames: ["Amber Thorn"],
      },
    ]);
  });

  it("keeps a missing other_name list empty and drops unknown fields", () => {
    const page = parseSpeciesListPage({
      current_page: 1,
      last_page: 1,
      total: 1,
      data: [
        {
          id: 5,
          common_name: "Violet Starbloom",
          scientific_name: ["Starbloom violacea"],
          image_url: "https://images.invalid/synthetic.jpg",
        },
      ],
    });
    // Unknown provider fields (images, filters) never reach the summary.
    expect(page.results[0]).toEqual({
      id: 5,
      commonName: "Violet Starbloom",
      scientificNames: ["Starbloom violacea"],
      otherNames: [],
    });
  });

  it("accepts a valid empty result page", () => {
    const page = parseSpeciesListPage(speciesListEmpty);
    expect(page.results).toEqual([]);
    expect(page.total).toBe(0);
  });

  it("rejects malformed envelopes/pagination", () => {
    expect(() => parseSpeciesListPage(speciesListMissingPagination)).toThrow();
    expect(() => parseSpeciesListPage(speciesListDataNotArray)).toThrow();
    expect(() => parseSpeciesListPage(speciesListNonObjectItem)).toThrow();
    expect(() => parseSpeciesListPage(null)).toThrow();
  });

  it("rejects invalid species identities", () => {
    expect(() => parseSpeciesListPage(speciesListBadItemId)).toThrow();
    expect(() => parseSpeciesListPage(speciesListZeroItemId)).toThrow();
    expect(() => parseSpeciesListPage(speciesListEmptyCommonName)).toThrow();
    expect(() => parseSpeciesListPage(speciesListNoScientificName)).toThrow();
    expect(() => parseSpeciesListPage(speciesListNonStringScientificName)).toThrow();
  });
});

describe("security bounds (006)", () => {
  const listItem = speciesListPageOne.data[0]!;
  const listWith = (data: unknown[]): unknown => ({
    current_page: 1,
    last_page: 1,
    total: data.length,
    data,
  });

  it("rejects unsafe counts and incoherent pagination", () => {
    for (const envelope of [
      { ...speciesListPageOne, current_page: 2, last_page: 1 },
      { ...speciesListPageOne, current_page: 1, last_page: 0 },
      { ...speciesListPageOne, last_page: Number.MAX_SAFE_INTEGER + 1 },
      { ...speciesListPageOne, total: Number.MAX_SAFE_INTEGER + 1 },
    ]) {
      expect(() => parseSpeciesListPage(envelope)).toThrow();
    }
    expect(() =>
      parseCareGuidePage({ ...careGuideEmpty, current_page: 2, last_page: 1 }, 101),
    ).toThrow();
  });

  it("caps species-list results before returning them", () => {
    expect(() =>
      parseSpeciesListPage(listWith(Array.from({ length: 1001 }, () => listItem))),
    ).toThrow(/1,000|1000/);
  });

  it("bounds common, scientific, and alternate names", () => {
    for (const mutation of [
      { common_name: "c".repeat(201) },
      { scientific_name: Array.from({ length: 51 }, (_, index) => `Species ${index}`) },
      { other_name: Array.from({ length: 51 }, (_, index) => `Alias ${index}`) },
      { scientific_name: ["s".repeat(201)] },
      { other_name: ["a".repeat(201)] },
    ]) {
      expect(() => parseSpeciesListPage(listWith([{ ...listItem, ...mutation }]))).toThrow();
    }

    const boundary = parseSpeciesListPage(listWith([{
      ...listItem,
      common_name: "c".repeat(200),
      scientific_name: Array.from({ length: 50 }, (_, index) => `Species ${index}`),
      other_name: Array.from({ length: 50 }, (_, index) => `Alias ${index}`),
    }]));
    expect(boundary.results).toHaveLength(1);
    expect(boundary.results[0]!.scientificNames).toHaveLength(50);
    expect(boundary.results[0]!.otherNames).toHaveLength(50);
  });

  it("rejects unsafe species identities in details and guides", () => {
    const unsafe = Number.MAX_SAFE_INTEGER + 1;
    expect(() =>
      parseSpeciesListPage(listWith([{ ...listItem, id: unsafe }])),
    ).toThrow(/safe integer/i);
    expect(() => mapSpeciesDetails({ ...speciesDetailsFull, id: unsafe }, unsafe)).toThrow(
      /safe integer/i,
    );
    const guideItem = careGuidePageOne.data[0]!;
    expect(() =>
      parseCareGuidePage(
        {
          ...careGuidePageOne,
          last_page: 1,
          data: [{ ...guideItem, species_id: unsafe }],
        },
        unsafe,
      ),
    ).toThrow(/safe integer/i);
  });
});

describe("mapSpeciesDetails (data-model §3 PerenualSpeciesDetails)", () => {
  it("maps full details including the exact day benchmark (7 days)", () => {
    // toEqual pins the key set: images and unknown fields stay dropped.
    expect(mapSpeciesDetails(speciesDetailsFull, 101)).toEqual({
      externalId: 101,
      commonName: "Violet Starbloom",
      scientificNames: ["Starbloom violacea"],
      family: "Synthetaceae",
      origin: ["Synthetic Isles"],
      type: "Flowering plant",
      cycle: "Perennial",
      watering: "Average water needs",
      sunlight: ["Bright indirect", "Morning sun"],
      description:
        "Slow-growing evergreen with violet, star-shaped blooms that open in late morning.",
      careLevel: "Easy",
      wateringIntervalDays: 7,
    });
  });

  it("maps minimal details with every optional field absent", () => {
    expect(mapSpeciesDetails(speciesDetailsMinimal, 102)).toEqual({
      externalId: 102,
      commonName: "Silver Fernmark",
      scientificNames: ["Fernmark argentea"],
    });
    const details = mapSpeciesDetails(speciesDetailsMinimal, 102);
    expect(details.wateringIntervalDays).toBeUndefined();
    expect(details.description).toBeUndefined();
    expect(details.family).toBeUndefined();
    expect(details.origin).toBeUndefined();
    expect(details.type).toBeUndefined();
  });

  it("keeps two scientific names and drops a non-integer benchmark value", () => {
    const details = mapSpeciesDetails(speciesDetailsMultiName, 103);
    expect(details.scientificNames).toEqual(["Sunlace cuprea", "Sunlace minor"]);
    expect(details.wateringIntervalDays).toBeUndefined();
  });

  it("keeps range-benchmark details valid without an interval", () => {
    const details = mapSpeciesDetails(speciesDetailsRangeBenchmark, 201);
    expect(details.externalId).toBe(201);
    expect(details.wateringIntervalDays).toBeUndefined();
  });

  it("rejects wrong/invalid identities", () => {
    expect(() => mapSpeciesDetails(speciesDetailsWrongId, 101)).toThrow();
    expect(() => mapSpeciesDetails(speciesDetailsBadId, 101)).toThrow();
    expect(() => mapSpeciesDetails(speciesDetailsNoScientificName, 101)).toThrow();
    expect(() => mapSpeciesDetails(speciesDetailsNonObject, 101)).toThrow();
  });
});

/* ------------------------------------------------------------------ */
/* 005 T002 — default_image normalization (contracts/perenual-images §2) */
/* ------------------------------------------------------------------ */

const imageDetails = {
  id: 101,
  common_name: "Violet Starbloom",
  scientific_name: ["Starbloom violacea"],
};

/** Synthetic provider-shaped default_image; every documented field present. */
function defaultImage(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    image_id: 9001,
    license: 5,
    license_name: "CC BY-SA 4.0",
    license_url: "https://licenses.invalid/by-sa/4.0",
    original_url: "https://images.invalid/original.jpg",
    regular_url: "https://images.invalid/regular.jpg",
    medium_url: "https://images.invalid/medium.jpg",
    small_url: "https://images.invalid/small.jpg",
    thumbnail: "https://images.invalid/thumbnail.jpg",
    ...overrides,
  };
}

function detailsWith(image: unknown): unknown {
  return { ...imageDetails, default_image: image };
}

describe("mapDefaultImage — hero/thumbnail variant chains (005 contract §2)", () => {
  it("prefers regular_url for the hero and thumbnail for the list", () => {
    expect(mapDefaultImage(defaultImage())).toEqual({
      url: "https://images.invalid/regular.jpg",
      thumbnailUrl: "https://images.invalid/thumbnail.jpg",
      licenseName: "CC BY-SA 4.0",
      licenseUrl: "https://licenses.invalid/by-sa/4.0",
    });
  });

  it("falls back through the documented hero chain", () => {
    expect(
      mapDefaultImage(defaultImage({ regular_url: undefined }))?.url,
    ).toBe("https://images.invalid/medium.jpg");
    expect(
      mapDefaultImage(
        defaultImage({ regular_url: undefined, medium_url: undefined }),
      )?.url,
    ).toBe("https://images.invalid/small.jpg");
    expect(
      mapDefaultImage(
        defaultImage({
          regular_url: undefined,
          medium_url: undefined,
          small_url: undefined,
        }),
      )?.url,
    ).toBe("https://images.invalid/original.jpg");
    expect(
      mapDefaultImage(
        defaultImage({
          regular_url: undefined,
          medium_url: undefined,
          small_url: undefined,
          original_url: undefined,
        }),
      )?.url,
    ).toBe("https://images.invalid/thumbnail.jpg");
  });

  it("falls back through the documented thumbnail chain", () => {
    expect(
      mapDefaultImage(defaultImage({ thumbnail: undefined }))?.thumbnailUrl,
    ).toBe("https://images.invalid/small.jpg");
    expect(
      mapDefaultImage(
        defaultImage({ thumbnail: undefined, small_url: undefined }),
      )?.thumbnailUrl,
    ).toBe("https://images.invalid/regular.jpg");
    expect(
      mapDefaultImage(
        defaultImage({
          thumbnail: undefined,
          small_url: undefined,
          regular_url: undefined,
        }),
      )?.thumbnailUrl,
    ).toBe("https://images.invalid/medium.jpg");
    expect(
      mapDefaultImage(
        defaultImage({
          thumbnail: undefined,
          small_url: undefined,
          regular_url: undefined,
          medium_url: undefined,
        }),
      )?.thumbnailUrl,
    ).toBe("https://images.invalid/original.jpg");
  });

  it("stores only the normalized shape, never raw provider fields", () => {
    const image = mapDefaultImage(defaultImage())!;
    expect(Object.keys(image).sort()).toEqual([
      "licenseName",
      "licenseUrl",
      "thumbnailUrl",
      "url",
    ]);
  });
});

describe("mapDefaultImage — URL validation (005 contract §2)", () => {
  it("skips non-https, credential-bearing, and invalid URLs to the next candidate", () => {
    const invalidRegular = [
      "http://images.invalid/regular.jpg",
      "https://user:pass@images.invalid/regular.jpg",
      "https://user@images.invalid/regular.jpg",
      "not-a-url",
      "",
      "   ",
      "data:image/png;base64,AAAA",
    ];
    for (const bad of invalidRegular) {
      expect(
        mapDefaultImage(defaultImage({ regular_url: bad }))?.url,
        bad,
      ).toBe("https://images.invalid/medium.jpg");
    }
    expect(
      mapDefaultImage(
        defaultImage({
          regular_url: "http://images.invalid/regular.jpg",
          medium_url: "https://user:pass@images.invalid/medium.jpg",
        }),
      )?.url,
    ).toBe("https://images.invalid/small.jpg");
  });

  it("applies the same rules to every thumbnail candidate", () => {
    expect(
      mapDefaultImage(
        defaultImage({ thumbnail: "http://images.invalid/thumbnail.jpg" }),
      )?.thumbnailUrl,
    ).toBe("https://images.invalid/small.jpg");
  });

  it("returns no image when no candidate is a usable https URL", () => {
    const allBad = defaultImage({
      original_url: "http://images.invalid/original.jpg",
      regular_url: "https://user:pass@images.invalid/regular.jpg",
      medium_url: "not-a-url",
      small_url: "",
      thumbnail: null,
    });
    expect(mapDefaultImage(allBad)).toBeUndefined();
    const details = mapSpeciesDetails(detailsWith(allBad), 101);
    expect(details.image).toBeUndefined();
    expect(details.externalId).toBe(101);
    expect(details.commonName).toBe("Violet Starbloom");
  });
});

describe("mapDefaultImage — license metadata (005 contract §2)", () => {
  it("keeps a non-empty trimmed license name", () => {
    expect(
      mapDefaultImage(defaultImage({ license_name: "  CC BY 4.0  " }))
        ?.licenseName,
    ).toBe("CC BY 4.0");
  });

  it("omits blank, non-string, and missing license names", () => {
    for (const value of ["", "   ", null, 42, undefined]) {
      const image = mapDefaultImage(defaultImage({ license_name: value }));
      expect(image?.licenseName, String(value)).toBeUndefined();
      // A license name problem never costs the image itself.
      expect(image?.url).toBe("https://images.invalid/regular.jpg");
    }
  });

  it("omits invalid license URLs and keeps a valid one", () => {
    for (const value of [
      "http://licenses.invalid/by",
      "https://user:pass@licenses.invalid/by",
      "not-a-url",
      "",
      null,
    ]) {
      expect(
        mapDefaultImage(defaultImage({ license_url: value }))?.licenseUrl,
        String(value),
      ).toBeUndefined();
    }
    expect(
      mapDefaultImage(defaultImage({ license_url: "https://licenses.invalid/x" }))
        ?.licenseUrl,
    ).toBe("https://licenses.invalid/x");
  });

  it("keeps name and URL independent of each other", () => {
    expect(
      mapDefaultImage(
        defaultImage({ license_name: null, license_url: "https://licenses.invalid/x" }),
      ),
    ).toEqual({
      url: "https://images.invalid/regular.jpg",
      thumbnailUrl: "https://images.invalid/thumbnail.jpg",
      licenseUrl: "https://licenses.invalid/x",
    });
    expect(
      mapDefaultImage(defaultImage({ license_url: "http://licenses.invalid/x" })),
    ).toEqual({
      url: "https://images.invalid/regular.jpg",
      thumbnailUrl: "https://images.invalid/thumbnail.jpg",
      licenseName: "CC BY-SA 4.0",
    });
  });
});

describe("mapDefaultImage — malformed image data never breaks details (005)", () => {
  it.each([undefined, null, "text", 42, [], true])(
    "returns undefined for %s",
    (value) => {
      expect(() => mapDefaultImage(value)).not.toThrow();
      expect(mapDefaultImage(value)).toBeUndefined();
    },
  );

  it("keeps the remaining details valid for every malformed image", () => {
    for (const value of [undefined, null, "text", 42, [], true, {}]) {
      const details = mapSpeciesDetails(
        { ...imageDetails, default_image: value },
        101,
      );
      expect(details.externalId).toBe(101);
      expect(details.commonName).toBe("Violet Starbloom");
      expect(details.image).toBeUndefined();
    }
  });

  it("attaches the image to details without disturbing other fields", () => {
    const details = mapSpeciesDetails(detailsWith(defaultImage()), 101);
    expect(details.image).toEqual({
      url: "https://images.invalid/regular.jpg",
      thumbnailUrl: "https://images.invalid/thumbnail.jpg",
      licenseName: "CC BY-SA 4.0",
      licenseUrl: "https://licenses.invalid/by-sa/4.0",
    });
    expect(details.scientificNames).toEqual(["Starbloom violacea"]);
  });
});

describe("exactWateringIntervalDays (data-model §3 benchmark rule)", () => {
  it("accepts one integer in the 1–120 day domain only", () => {
    expect(exactWateringIntervalDays(benchmarkExactDays)).toBe(7);
    expect(exactWateringIntervalDays({ unit: "days", value: [120] })).toBe(120);
    expect(exactWateringIntervalDays({ unit: "days", value: [1] })).toBe(1);
  });

  it("rejects ranges, prose, other units, and out-of-domain values", () => {
    expect(exactWateringIntervalDays(benchmarkRangeDays)).toBeUndefined();
    expect(exactWateringIntervalDays(benchmarkProse)).toBeUndefined();
    expect(exactWateringIntervalDays(benchmarkOtherUnit)).toBeUndefined();
    expect(exactWateringIntervalDays(benchmarkValueAboveRange)).toBeUndefined();
    expect(exactWateringIntervalDays(benchmarkValueZero)).toBeUndefined();
    expect(exactWateringIntervalDays(benchmarkValueNonInteger)).toBeUndefined();
    expect(exactWateringIntervalDays(benchmarkValueEmpty)).toBeUndefined();
    expect(exactWateringIntervalDays(null)).toBeUndefined();
    expect(exactWateringIntervalDays(undefined)).toBeUndefined();
    expect(exactWateringIntervalDays("days")).toBeUndefined();
    // The benchmark is advisory: it never invalidates a details response.
  });
});

describe("parseCareGuidePage (data-model §3 CareGuideSection)", () => {
  it("maps declared page one to plain-text sections", () => {
    const page = parseCareGuidePage(careGuidePageOne, 101);
    expect(page.currentPage).toBe(1);
    expect(page.lastPage).toBe(2);
    expect(page.total).toBe(3);
    expect(page.sections).toEqual([
      {
        id: "9001",
        type: "watering",
        description:
          "Water when the top centimeter of soil feels dry; avoid leaving roots in standing water.",
      },
      {
        id: "9002",
        type: "sunlight",
        description:
          "Give bright, indirect light; shade the specimen from harsh midday rays.",
      },
    ]);
  });

  it("maps declared page two so all pages can be combined", () => {
    const page = parseCareGuidePage(careGuidePageTwo, 101);
    expect(page.currentPage).toBe(2);
    expect(page.lastPage).toBe(2);
    expect(page.sections).toHaveLength(1);
    expect(page.sections[0]).toEqual({
      id: "9003",
      type: "pruning",
      description:
        "Trim spent blooms at the base to encourage a second flush later in the season.",
    });
  });

  it("accepts empty guide data as a valid no-guide result", () => {
    const page = parseCareGuidePage(careGuideEmpty, 101);
    expect(page.sections).toEqual([]);
    expect(page.total).toBe(0);
  });

  it("rejects entries for a different species or with blank required text", () => {
    expect(() => parseCareGuidePage(careGuideWrongSpeciesItem, 101)).toThrow();
    expect(() => parseCareGuidePage(careGuideEmptyDescription, 101)).toThrow();
    expect(() => parseCareGuidePage(careGuideMissingType, 101)).toThrow();
    expect(() => parseCareGuidePage(careGuideMissingId, 101)).toThrow();
    expect(() => parseCareGuidePage(careGuideNullData, 101)).toThrow();
    expect(() => parseCareGuidePage(careGuideMissingPagination, 101)).toThrow();
  });
});

/* ------------------------------------------------------------------ */
/* 003 US3 (T031) — starting-plan proposal derivation (data-model §4)   */
/* ------------------------------------------------------------------ */

describe("proposalForDetails (data-model §4 Starting Care Plan Proposal)", () => {
  it("proposes the exact provider day interval, labeled Perenual", () => {
    const proposal = proposalForDetails({
      externalId: 901,
      commonName: "Window Monstera",
      scientificNames: ["Monstera deliciosa"],
      wateringIntervalDays: 7,
    });
    expect(proposal).toEqual({
      externalId: 901,
      wateringIntervalDays: 7,
      origin: "perenual",
      activities: ["watering"],
    });
  });

  it("recommends the labeled generic 14-day plan without any interval", () => {
    const proposal = proposalForDetails({
      externalId: 902,
      commonName: "Fernmark Argentea",
      scientificNames: ["Fernmark argentea"],
    });
    expect(proposal).toEqual({
      externalId: 902,
      wateringIntervalDays: 14,
      origin: "generic",
      activities: ["watering"],
    });
  });

  it("never proposes another recurring activity besides watering", () => {
    for (const details of [
      mapSpeciesDetails(speciesDetailsFull, 101),
      mapSpeciesDetails(speciesDetailsRangeBenchmark, 201),
    ]) {
      const proposal = proposalForDetails(details);
      expect(proposal.activities).toEqual(["watering"]);
      expect(proposal.wateringIntervalDays).toBeGreaterThanOrEqual(1);
      expect(proposal.wateringIntervalDays).toBeLessThanOrEqual(120);
      expect(proposal.origin === "perenual" || proposal.origin === "generic").toBe(true);
    }
  });

  it("falls back to an unambiguous care-guide cadence when the benchmark is absent", () => {
    const proposal = proposalForDetails(
      {
        externalId: 1216,
        commonName: "begonia",
        scientificNames: ["Begonia 'River Nile'"],
      },
      [
        {
          id: "1969",
          type: "watering",
          description:
            "Begonias should be watered about once a week. In warm weather, twice a week.",
        },
      ],
    );
    expect(proposal).toEqual({
      externalId: 1216,
      wateringIntervalDays: 7,
      origin: "perenual",
      activities: ["watering"],
    });
  });

  it("prefers the exact benchmark over any care-guide cadence", () => {
    const proposal = proposalForDetails(
      {
        externalId: 901,
        commonName: "Window Monstera",
        scientificNames: ["Monstera deliciosa"],
        wateringIntervalDays: 10,
      },
      [{ id: "7100", type: "watering", description: "Water once a week." }],
    );
    expect(proposal.wateringIntervalDays).toBe(10);
  });
});

describe("care-guide watering cadence (proposal fallback)", () => {
  it("reads common cadence phrasings into day intervals", () => {
    const cases: Array<[string, number]> = [
      ["Water about once a week.", 7],
      ["Water once per week.", 7],
      ["Water twice a week.", 4],
      ["Water three times a week.", 2],
      ["Water every 10 days.", 10],
      ["Water every two weeks.", 14],
      ["Water once every two weeks.", 14],
      ["Water every other week.", 14],
      ["Water once a month.", 30],
      ["Weekly watering is best.", 7],
      ["Water daily.", 1],
    ];
    for (const [text, days] of cases) {
      expect(wateringIntervalFromText(text), text).toBe(days);
    }
  });

  it("uses the first cadence mentioned in the guide", () => {
    expect(
      wateringIntervalFromText(
        "Water about once a week, letting the soil dry out. During warm weather, water twice a week.",
      ),
    ).toBe(7);
  });

  it("refuses ranges, out-of-range values, and prose without a cadence", () => {
    for (const text of [
      "Water every 2–3 weeks.",
      "Water every 2 to 3 weeks.",
      "Water every 200 days.",
      "Water when the top centimetre of soil feels dry.",
    ]) {
      expect(wateringIntervalFromText(text), text).toBeUndefined();
    }
  });

  it("only considers watering sections of the guide", () => {
    const guides = [
      { id: "1", type: "pruning", description: "Prune once a week." },
      { id: "2", type: "sunlight", description: "Bright, indirect light." },
    ];
    expect(careGuideWateringIntervalDays(guides)).toBeUndefined();
    expect(
      careGuideWateringIntervalDays([
        ...guides,
        { id: "3", type: "watering", description: "Water once a week." },
      ]),
    ).toBe(7);
  });
});

describe("normalized botanical matching (data-model §2 / research §R9)", () => {
  const summaries = (parseSpeciesListPage(speciesListPageOne).results);

  it("normalizes case, diacritics, and whitespace", () => {
    expect(normalizeBotanical("  Starbloom   Violacea ")).toBe(
      "starbloom violacea",
    );
    expect(normalizeBotanical("Sunlacé cupréa")).toBe("sunlace cuprea");
    expect(normalizeBotanical("")).toBe("");
  });

  it("matches exactly one distinct exact botanical candidate", () => {
    const outcome: BotanicalMatchOutcome = resolveBotanicalMatch(
      "Starbloom violacea",
      summaries,
    );
    expect(outcome).toEqual({
      state: "matched",
      selectedId: 101,
      matchedBy: "botanical",
    });
  });

  it("matches after normalization of the query", () => {
    expect(resolveBotanicalMatch("  STARBLOOM   violacea ", summaries).state).toBe(
      "matched",
    );
  });

  it("matches the second listed scientific name too", () => {
    expect(resolveBotanicalMatch("sunlace minor", summaries)).toEqual({
      state: "matched",
      selectedId: 103,
      matchedBy: "botanical",
    });
  });

  it("auto-matches when one exact result is accompanied by non-exact ones", () => {
    const outcome = resolveBotanicalMatch("Starbloom violacea", [
      summaries[2]!, // Sunlace — non-exact candidate
      summaries[0]!, // exact match
    ]);
    expect(outcome).toEqual({
      state: "matched",
      selectedId: 101,
      matchedBy: "botanical",
    });
  });

  it("treats repeated provider listings of one species as a single candidate", () => {
    const outcome = resolveBotanicalMatch("Starbloom violacea", [
      summaries[0]!,
      summaries[0]!,
    ]);
    expect(outcome).toEqual({
      state: "matched",
      selectedId: 101,
      matchedBy: "botanical",
    });
  });

  it("requires selection when several distinct candidates match exactly", () => {
    // Two distinct external species both list the same botanical name.
    const twinListing = {
      id: 102,
      commonName: "Silver Starbloom",
      scientificNames: ["Starbloom violacea"],
      otherNames: [],
    };
    const outcome = resolveBotanicalMatch("Starbloom violacea", [
      summaries[0]!, // exact match, id 101
      twinListing, // exact match, id 102
    ]);
    expect(outcome.state).toBe("needsSelection");
    if (outcome.state === "needsSelection") {
      expect(outcome.candidates.map((c) => c.id)).toEqual([101, 102]);
    }
  });

  it("requires selection when only non-exact candidates exist", () => {
    const outcome = resolveBotanicalMatch("Thornwood ambar", summaries);
    expect(outcome.state).toBe("needsSelection");
    if (outcome.state === "needsSelection") {
      expect(outcome.candidates).toHaveLength(3); // every provider candidate
      expect(outcome.candidates[0]!.commonName).toBe("Violet Starbloom");
    }
  });

  it("reports no match only for an empty candidate set", () => {
    expect(resolveBotanicalMatch("Thornwood ambar", [])).toEqual({ state: "none" });
  });
});

describe("external duplicate detection (data-model §2, research §R9)", () => {
  const duplicateSummary = {
    id: 301,
    commonName: "Amber Thornwood",
    scientificNames: ["Thornwood ambar"],
    otherNames: [],
  };

  it("prefers the retained external species ID over name evidence", () => {
    const locals: LocalSpeciesIdentity[] = [
      { id: "bundled-with-same-name", botanicalName: "Thornwood ambar" },
      {
        id: "perenual:301",
        botanicalName: "Something completely different",
        perenualId: 301,
      },
    ];
    expect(findExternalDuplicate(duplicateSummary, locals)).toBe("perenual:301");
  });

  it("flags an exact normalized botanical name collision", () => {
    const locals: LocalSpeciesIdentity[] = [
      { id: "thornwood-bundled", botanicalName: "Thornwood   ambar" },
    ];
    expect(findExternalDuplicate(duplicateSummary, locals)).toBe(
      "thornwood-bundled",
    );
  });

  it("checks every validated scientific name of the external species", () => {
    const locals: LocalSpeciesIdentity[] = [
      { id: "sunlace-minor-local", botanicalName: "Sunlace minor" },
    ];
    expect(
      findExternalDuplicate(
        {
          id: 402,
          commonName: "Copper Sunlace",
          scientificNames: ["Sunlace cuprea", "Sunlace minor"],
          otherNames: [],
        },
        locals,
      ),
    ).toBe("sunlace-minor-local");
  });

  it("reports no duplicate for unrelated species", () => {
    const locals: LocalSpeciesIdentity[] = [
      { id: "monstera-bundled", botanicalName: "Monstera deliciosa" },
      { id: "another-bundled", botanicalName: "Dracaena marginata" },
    ];
    expect(findExternalDuplicate(duplicateSummary, locals)).toBeNull();
    expect(findExternalDuplicate(duplicateSummary, [])).toBeNull();
  });
});
