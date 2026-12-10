/**
 * Synthetic Perenual provider fixtures (feature 003, task T002).
 *
 * Fully invented species names, texts, and identifiers — no real
 * credential, no authenticated URL, no content copied from the provider.
 * URLs use the reserved `.invalid` TLD so no fixture can ever resolve a
 * real page. Shapes mirror the documented raw response fields
 * (`data[]`, `current_page`, `last_page`, `total`, `common_name`,
 * `scientific_name`, `other_name`, `section[]`, `watering_general_benchmark`)
 * so the pure mapping and the injected-fetch adapter run against
 * provider-shaped JSON without touching the network.
 *
 * Consumed by tests/unit/perenual-mapping.test.ts and
 * tests/contract/perenual-adapter.test.ts.
 */

/** Not a secret: a deliberately fake sentinel used only to prove exclusion. */
export const SENTINEL_CREDENTIAL = "sentinel-not-a-real-credential";

/* ------------------------------------------------------------------ */
/* raw response shapes (documented field names, synthetic values)      */
/* ------------------------------------------------------------------ */

export interface RawWateringBenchmark {
  unit: string;
  value: number[];
}

export interface RawGuideSection {
  /** Provider section identifier (numeric in these synthetic shapes). */
  id: number | string;
  type: string;
  description: string;
}

export interface RawGuideItem {
  species_id: number;
  common_name?: string;
  scientific_name?: string[];
  section: RawGuideSection[];
}

export interface RawPagedEnvelope {
  current_page: number;
  last_page: number;
  total: number;
}

export interface RawSpeciesListItem {
  id: number;
  common_name: string;
  scientific_name: string[];
  other_name?: string[] | null;
  /** Provider payloads carry images and other fields this feature ignores. */
  [extra: string]: unknown;
}

export interface RawSpeciesListPage extends RawPagedEnvelope {
  data: RawSpeciesListItem[];
}

export interface RawCareGuidePage extends RawPagedEnvelope {
  data: RawGuideItem[];
}

export interface RawSpeciesDetails {
  id: number;
  common_name: string;
  scientific_name: string[];
  other_name?: string[] | null;
  family?: string | null;
  origin?: string[] | null;
  type?: string | null;
  cycle?: string | null;
  watering?: string | null;
  watering_general_benchmark?: RawWateringBenchmark | null;
  sunlight?: string[] | null;
  description?: string | null;
  care_level?: string | null;
  [extra: string]: unknown;
}

/* ------------------------------------------------------------------ */
/* species-list (search) pages — pagination + nullable optionals       */
/* ------------------------------------------------------------------ */

/** Declared second page: the adapter must stop after page 1. */
export const speciesListPageTwo: RawSpeciesListPage = {
  current_page: 2,
  last_page: 2,
  total: 4,
  data: [
    {
      id: 201,
      common_name: "Amber Thornwood",
      scientific_name: ["Thornwood ambar"],
      other_name: ["Amber Thorn"],
    },
  ],
};

export const speciesListPageOne: RawSpeciesListPage = {
  current_page: 1,
  last_page: 2,
  total: 4,
  data: [
    {
      id: 101,
      common_name: "Violet Starbloom",
      scientific_name: ["Starbloom violacea"],
      other_name: ["Star Bloom", "Purple Starbloom"],
      image_url: "https://images.invalid/synthetic-violet-starbloom.jpg",
    },
    {
      id: 102,
      common_name: "Silver Fernmark",
      scientific_name: ["Fernmark argentea"],
      other_name: null,
    },
    {
      id: 103,
      common_name: "Copper Sunlace",
      scientific_name: ["Sunlace cuprea", "Sunlace minor"],
      other_name: [],
    },
  ],
};

/** A search that found nothing: still a valid page envelope. */
export const speciesListEmpty: RawSpeciesListPage = {
  current_page: 1,
  last_page: 1,
  total: 0,
  data: [],
};

/* -------------------- malformed species-list responses ------------- */

/** Numeric pagination fields missing — rejected as invalidResponse. */
export const speciesListMissingPagination: unknown = {
  data: [
    {
      id: 101,
      common_name: "Violet Starbloom",
      scientific_name: ["Starbloom violacea"],
    },
  ],
};

/** `id` must be a positive integer — strings and zero are rejected. */
export const speciesListBadItemId: unknown = {
  current_page: 1,
  last_page: 1,
  total: 2,
  data: [
    {
      id: "101",
      common_name: "Violet Starbloom",
      scientific_name: ["Starbloom violacea"],
    },
  ],
};

export const speciesListZeroItemId: unknown = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [{ id: 0, common_name: "Violet Starbloom", scientific_name: ["Starbloom violacea"] }],
};

/** Required identity names: empty common names are rejected. */
export const speciesListEmptyCommonName: unknown = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [{ id: 101, common_name: "   ", scientific_name: ["Starbloom violacea"] }],
};

/** A species without at least one scientific name cannot be matched. */
export const speciesListNoScientificName: unknown = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [{ id: 101, common_name: "Violet Starbloom", scientific_name: [] }],
};

export const speciesListNonStringScientificName: unknown = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [{ id: 101, common_name: "Violet Starbloom", scientific_name: [42] }],
};

export const speciesListNonObjectItem: unknown = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [{ id: 101, common_name: "Violet Starbloom" }, "not-an-item"],
};

export const speciesListDataNotArray: unknown = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: { id: 101 },
};

/** Deliberately not JSON — covers non-JSON success-status responses. */
export const notJsonBody: unknown = "<html>synthetic non-JSON page</html>";

/* ------------------------------------------------------------------ */
/* species details — full, minimal/nullable, and benchmark variants    */
/* ------------------------------------------------------------------ */

/** Exact structured day benchmark: the only scheduling-eligible shape. */
export const benchmarkExactDays: RawWateringBenchmark = { unit: "days", value: [7] };

export const benchmarkRangeDays: RawWateringBenchmark = { unit: "days", value: [3, 7] };
export const benchmarkProse: unknown = "Every 5 to 7 days";
export const benchmarkOtherUnit: RawWateringBenchmark = { unit: "weeks", value: [2] };
export const benchmarkValueAboveRange: RawWateringBenchmark = { unit: "days", value: [121] };
export const benchmarkValueZero: RawWateringBenchmark = { unit: "days", value: [0] };
export const benchmarkValueNonInteger: RawWateringBenchmark = { unit: "days", value: [2.5] };
export const benchmarkValueEmpty: RawWateringBenchmark = { unit: "days", value: [] };

export const speciesDetailsFull: RawSpeciesDetails = {
  id: 101,
  common_name: "Violet Starbloom",
  scientific_name: ["Starbloom violacea"],
  other_name: ["Star Bloom", "Purple Starbloom"],
  family: "Synthetaceae",
  origin: ["Synthetic Isles"],
  type: "Flowering plant",
  cycle: "Perennial",
  watering: "Average water needs",
  watering_general_benchmark: benchmarkExactDays,
  sunlight: ["Bright indirect", "Morning sun"],
  description:
    "Slow-growing evergreen with violet, star-shaped blooms that open in late morning.",
  care_level: "Easy",
  image_url: "https://images.invalid/synthetic-violet-starbloom-detail.jpg",
};

/** Only names present; every optional field is null or absent. */
export const speciesDetailsMinimal: RawSpeciesDetails = {
  id: 102,
  common_name: "Silver Fernmark",
  scientific_name: ["Fernmark argentea"],
  other_name: null,
  family: null,
  origin: null,
  type: null,
  cycle: null,
  watering: null,
  watering_general_benchmark: null,
  sunlight: null,
  description: null,
  care_level: null,
};

/** Multi-scientific-name details with a non-integer benchmark value. */
export const speciesDetailsMultiName: RawSpeciesDetails = {
  id: 103,
  common_name: "Copper Sunlace",
  scientific_name: ["Sunlace cuprea", "Sunlace minor"],
  other_name: [],
  watering_general_benchmark: benchmarkValueNonInteger,
};

/** A range benchmark never produces an interval — details stay valid. */
export const speciesDetailsRangeBenchmark: RawSpeciesDetails = {
  id: 201,
  common_name: "Amber Thornwood",
  scientific_name: ["Thornwood ambar"],
  watering_general_benchmark: benchmarkRangeDays,
};

/* -------------------- malformed/invalid details -------------------- */

export const speciesDetailsBadId: unknown = {
  id: "101",
  common_name: "Violet Starbloom",
  scientific_name: ["Starbloom violacea"],
};

export const speciesDetailsWrongId: unknown = {
  id: 202,
  common_name: "Violet Starbloom",
  scientific_name: ["Starbloom violacea"],
};

export const speciesDetailsNoScientificName: unknown = {
  id: 101,
  common_name: "Violet Starbloom",
  scientific_name: [],
};

export const speciesDetailsNonObject: unknown = "not-an-object";

/* ------------------------------------------------------------------ */
/* care guides — declared pages, empty guides, malformed entries       */
/* ------------------------------------------------------------------ */

export const careGuidePageOne: RawCareGuidePage = {
  current_page: 1,
  last_page: 2,
  total: 3,
  data: [
    {
      species_id: 101,
      common_name: "Violet Starbloom",
      scientific_name: ["Starbloom violacea"],
      section: [
        {
          id: 9001,
          type: "watering",
          description:
            "Water when the top centimeter of soil feels dry; avoid leaving roots in standing water.",
        },
        {
          id: 9002,
          type: "sunlight",
          description:
            "Give bright, indirect light; shade the specimen from harsh midday rays.",
        },
      ],
    },
  ],
};

export const careGuidePageTwo: RawCareGuidePage = {
  current_page: 2,
  last_page: 2,
  total: 3,
  data: [
    {
      species_id: 101,
      common_name: "Violet Starbloom",
      scientific_name: ["Starbloom violacea"],
      section: [
        {
          id: 9003,
          type: "pruning",
          description:
            "Trim spent blooms at the base to encourage a second flush later in the season.",
        },
      ],
    },
  ],
};

/** `data: []` is valid — the provider offers no guide for the species. */
export const careGuideEmpty: RawCareGuidePage = {
  current_page: 1,
  last_page: 1,
  total: 0,
  data: [],
};

/* -------------------- malformed care-guide responses --------------- */

/** An entry for a different species must be rejected, not silently kept. */
export const careGuideWrongSpeciesItem: RawCareGuidePage = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [
    {
      species_id: 201,
      common_name: "Amber Thornwood",
      scientific_name: ["Thornwood ambar"],
      section: [
        {
          id: 9001,
          type: "watering",
          description: "Water when the top centimeter of soil feels dry.",
        },
      ],
    },
  ],
};

export const careGuideEmptyDescription: unknown = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [
    {
      species_id: 101,
      section: [
        { id: 9001, type: "watering", description: "   " },
      ],
    },
  ],
};

export const careGuideMissingType: unknown = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [
    {
      species_id: 101,
      section: [
        { id: 9001, description: "Water when the top centimeter of soil feels dry." },
      ],
    },
  ],
};

export const careGuideMissingId: unknown = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [
    {
      species_id: 101,
      section: [
        { type: "watering", description: "Water when the top centimeter of soil feels dry." },
      ],
    },
  ],
};

export const careGuideMissingPagination: unknown = {
  data: [
    {
      species_id: 101,
      section: [
        { id: 9001, type: "watering", description: "Water when the soil feels dry." },
      ],
    },
  ],
};

export const careGuideNullData: unknown = {
  current_page: 1,
  last_page: 1,
  total: 0,
  data: null,
};
