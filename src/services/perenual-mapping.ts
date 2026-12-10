/**
 * Pure Perenual response validation and mapping (003 T012).
 *
 * Shapes follow data-model.md §2 (ExternalSpeciesSummary) and §3
 * (PerenualSpeciesDetails, CareGuideSection). All raw response parsers assume
 * a FLAT top-level object (details responses have no `data[]` envelope,
 * unlike the paginated list/guide envelopes) — this mapping is adapter policy
 * until the T045 opt-in live smoke test confirms the real success shape.
 *
 * The layer is pure: no fetch, no persistence, no timestamps, and no logging —
 * thrown messages name only the failing field path, never provider content,
 * and unknown provider fields (other images, filters) are dropped. The one
 * exception is the 005 `default_image`: it is validated and normalized into
 * `PerenualImage` at this boundary and can never throw.
 */
import type {
  CareGuideSection,
  ExternalSpeciesSummary,
  PerenualImage,
  PerenualSpeciesDetails,
} from "../data/db";

/* ------------------------------------------------------------------ */
/* result shapes                                                       */
/* ------------------------------------------------------------------ */

/** Validated species-list page (contracts/perenual-adapter.md). */
export interface SpeciesSearchPage {
  results: ExternalSpeciesSummary[];
  currentPage: number;
  lastPage: number;
  total: number;
}

/** Validated care-guide page: the sections it contributed plus its pagination. */
export interface CareGuidePage {
  sections: CareGuideSection[];
  currentPage: number;
  lastPage: number;
  total: number;
}

/**
 * Botanical match decision for a bundled species (data-model.md §2):
 * automatic only for exactly one distinct exact match; several exact — or
 * only non-exact — candidates await explicit user selection.
 */
export type BotanicalMatchOutcome =
  | { state: "matched"; selectedId: number; matchedBy: "botanical" }
  | { state: "needsSelection"; candidates: ExternalSpeciesSummary[] }
  | { state: "none" };

/** Local catalog identity used for duplicate comparisons. */
export interface LocalSpeciesIdentity {
  id: string;
  botanicalName: string;
  /** Confirmed provider ID retained on the local record, when any. */
  perenualId?: number;
}

/* ------------------------------------------------------------------ */
/* low-level validation helpers (messages carry no provider content)   */
/* ------------------------------------------------------------------ */

function asObject(value: unknown, where: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${where}: expected an object.`);
  }
  return value as Record<string, unknown>;
}

function asPositiveInt(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new Error(`${where}: expected a positive integer.`);
  }
  return value;
}

function asCount(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    throw new Error(`${where}: expected a non-negative integer.`);
  }
  return value;
}

function asNonEmptyString(value: unknown, where: string): string {
  if (typeof value !== "string") {
    throw new Error(`${where}: expected a string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    throw new Error(`${where}: expected a non-empty string.`);
  }
  return trimmed;
}

function optionalNonEmptyString(value: unknown, where: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw new Error(`${where}: expected a string or null.`);
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}

/** Required names: junk entries are dropped, but at least one name must remain. */
function requiredNameList(value: unknown, where: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${where}: expected a name array.`);
  }
  const names = value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  if (names.length === 0) {
    throw new Error(`${where}: needs at least one name.`);
  }
  return names;
}

/** Optional display name lists: null/absent and empty become undefined. */
function optionalNameList(value: unknown, where: string): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value)) {
    throw new Error(`${where}: expected a name array or null.`);
  }
  const names = value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  return names.length === 0 ? undefined : names;
}

/* ------------------------------------------------------------------ */
/* provider image normalization (005 contracts/perenual-images.md §2)  */
/* ------------------------------------------------------------------ */

/** Hero preference: regular → medium → small → original → thumbnail. */
const HERO_IMAGE_FIELDS = [
  "regular_url",
  "medium_url",
  "small_url",
  "original_url",
  "thumbnail",
] as const;

/** List preference: thumbnail → small → regular → medium → original. */
const THUMBNAIL_IMAGE_FIELDS = [
  "thumbnail",
  "small_url",
  "regular_url",
  "medium_url",
  "original_url",
] as const;

/**
 * Accepts only an absolute `https:` URL with a host and no embedded
 * username/password. Returns the normalized URL or undefined (never throws).
 */
function absoluteHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== "https:") return undefined;
  if (parsed.hostname.length === 0) return undefined;
  if (parsed.username.length > 0 || parsed.password.length > 0) return undefined;
  return parsed.toString();
}

function firstUsableImageUrl(
  entry: Record<string, unknown>,
  fields: readonly string[],
): string | undefined {
  for (const field of fields) {
    const url = absoluteHttpsUrl(entry[field]);
    if (url !== undefined) return url;
  }
  return undefined;
}

/**
 * Normalizes the v2 species-details `default_image` object into the stored
 * value object. Missing, null, or malformed data means "no image" — this
 * function never throws for image problems and never emits raw provider
 * fields. Only the documented `default_image` object is read.
 */
export function mapDefaultImage(raw: unknown): PerenualImage | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return undefined;
  }
  const entry = raw as Record<string, unknown>;
  const url = firstUsableImageUrl(entry, HERO_IMAGE_FIELDS);
  if (url === undefined) return undefined;
  // Independent field orders, but the same candidate set: fall back to the
  // hero URL if a future edit ever makes the thumbnail order narrower.
  const thumbnailUrl =
    firstUsableImageUrl(entry, THUMBNAIL_IMAGE_FIELDS) ?? url;
  const licenseName =
    typeof entry.license_name === "string" &&
    entry.license_name.trim().length > 0
      ? entry.license_name.trim()
      : undefined;
  const licenseUrl = absoluteHttpsUrl(entry.license_url);
  return {
    url,
    thumbnailUrl,
    ...(licenseName !== undefined ? { licenseName } : {}),
    ...(licenseUrl !== undefined ? { licenseUrl } : {}),
  };
}

function paginationFields(
  envelope: Record<string, unknown>,
  where: string,
): { currentPage: number; lastPage: number; total: number } {
  return {
    currentPage: asPositiveInt(envelope.current_page, `${where}.current_page`),
    lastPage: asCount(envelope.last_page, `${where}.last_page`),
    total: asCount(envelope.total, `${where}.total`),
  };
}

/* ------------------------------------------------------------------ */
/* species-list (search) pages                                         */
/* ------------------------------------------------------------------ */

export function parseSpeciesListPage(raw: unknown): SpeciesSearchPage {
  const envelope = asObject(raw, "species list response");
  const itemList = envelope.data;
  if (!Array.isArray(itemList)) {
    throw new Error("species list response.data: expected an array.");
  }
  const results: ExternalSpeciesSummary[] = [];
  for (const [index, item] of itemList.entries()) {
    const entry = asObject(item, `species list response.data[${index}]`);
    results.push({
      id: asPositiveInt(entry.id, `species list response.data[${index}].id`),
      commonName: asNonEmptyString(
        entry.common_name,
        `species list response.data[${index}].common_name`,
      ),
      scientificNames: requiredNameList(
        entry.scientific_name,
        `species list response.data[${index}].scientific_name`,
      ),
      otherNames:
        entry.other_name === undefined || entry.other_name === null
          ? []
          : otherNamesOf(entry.other_name, index),
    });
  }
  return {
    results,
    ...paginationFields(envelope, "species list response"),
  };
}

/** Nullable/absent other-name lists default to []; junk entries are dropped. */
function otherNamesOf(value: unknown, index: number): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`species list response.data[${index}].other_name: expected an array or null.`);
  }
  return value
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/* ------------------------------------------------------------------ */
/* species details                                                     */
/* ------------------------------------------------------------------ */

export function mapSpeciesDetails(
  raw: unknown,
  expectedExternalId: number,
): PerenualSpeciesDetails {
  const entry = asObject(raw, "species details response");
  const externalId = asPositiveInt(entry.id, "species details response.id");
  if (externalId !== expectedExternalId) {
    throw new Error(
      "species details response.id: species identity does not match the request.",
    );
  }
  const text = (field: string): string | undefined =>
    optionalNonEmptyString(entry[field], `species details response.${field}`);
  const family = text("family");
  const origin = optionalNameList(entry.origin, "species details response.origin");
  const type = text("type");
  const cycle = text("cycle");
  const watering = text("watering");
  const sunlight = optionalNameList(entry.sunlight, "species details response.sunlight");
  const description = text("description");
  const careLevel = text("care_level");
  const exactInterval = exactWateringIntervalDays(entry.watering_general_benchmark);
  // Optional image (005): a provider image problem never invalidates details.
  const image = mapDefaultImage(entry.default_image);
  return {
    externalId,
    commonName: asNonEmptyString(
      entry.common_name,
      "species details response.common_name",
    ),
    scientificNames: requiredNameList(
      entry.scientific_name,
      "species details response.scientific_name",
    ),
    ...(family !== undefined ? { family } : {}),
    ...(origin !== undefined ? { origin } : {}),
    ...(type !== undefined ? { type } : {}),
    ...(cycle !== undefined ? { cycle } : {}),
    ...(watering !== undefined ? { watering } : {}),
    ...(sunlight !== undefined ? { sunlight } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(careLevel !== undefined ? { careLevel } : {}),
    ...(exactInterval !== undefined ? { wateringIntervalDays: exactInterval } : {}),
    ...(image !== undefined ? { image } : {}),
  };
}

/**
 * Scheduling benchmark rule (data-model.md §3): only a structured benchmark
 * with unit "days" and exactly one integer value in 1–120 yields an
 * interval. Ranges, prose, other units, empty/null/missing benchmarks stay
 * undefined WITHOUT invalidating the details response.
 */
export function exactWateringIntervalDays(
  benchmark: unknown,
): number | undefined {
  if (typeof benchmark !== "object" || benchmark === null) return undefined;
  const entry = benchmark as Record<string, unknown>;
  if (
    typeof entry.unit !== "string" ||
    entry.unit.trim().toLowerCase() !== "days"
  ) {
    return undefined;
  }
  const values = entry.value;
  if (!Array.isArray(values) || values.length !== 1) return undefined;
  const candidate = values[0];
  if (typeof candidate !== "number" || !Number.isInteger(candidate)) {
    return undefined;
  }
  if (candidate < 1 || candidate > 120) return undefined;
  return candidate;
}

/* ------------------------------------------------------------------ */
/* care guides                                                         */
/* ------------------------------------------------------------------ */

export function parseCareGuidePage(
  raw: unknown,
  expectedSpeciesId: number,
): CareGuidePage {
  const envelope = asObject(raw, "care guide response");
  const itemList = envelope.data;
  if (!Array.isArray(itemList)) {
    throw new Error("care guide response.data: expected an array.");
  }
  const sections: CareGuideSection[] = [];
  for (const [index, item] of itemList.entries()) {
    const entry = asObject(item, `care guide response.data[${index}]`);
    const speciesId = asPositiveInt(
      entry.species_id,
      `care guide response.data[${index}].species_id`,
    );
    if (speciesId !== expectedSpeciesId) {
      throw new Error(
        `care guide response.data[${index}]: guide belongs to a different species.`,
      );
    }
    const sectionList = entry.section;
    if (!Array.isArray(sectionList)) {
      throw new Error(
        `care guide response.data[${index}].section: expected an array.`,
      );
    }
    for (const [sectionIndex, rawSection] of sectionList.entries()) {
      const section = asObject(
        rawSection,
        `care guide response.data[${index}].section[${sectionIndex}]`,
      );
      sections.push({
        id: asSectionId(section.id, `care guide response.data[${index}].section[${sectionIndex}].id`),
        type: asNonEmptyString(
          section.type,
          `care guide response.data[${index}].section[${sectionIndex}].type`,
        ),
        description: asNonEmptyString(
          section.description,
          `care guide response.data[${index}].section[${sectionIndex}].description`,
        ),
      });
    }
  }
  return {
    sections,
    ...paginationFields(envelope, "care guide response"),
  };
}

function asSectionId(value: unknown, where: string): string {
  if (typeof value === "number" && Number.isInteger(value)) {
    return String(value);
  }
  return asNonEmptyString(value, where);
}

/* ------------------------------------------------------------------ */
/* matching and duplicate detection (pure, research §R9)               */
/* ------------------------------------------------------------------ */

/** Lowercase, diacritic-free, whitespace-collapsed botanical identity. */
export function normalizeBotanical(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .replace(/\s+/g, " ");
}

export function resolveBotanicalMatch(
  queryBotanicalName: string,
  summaries: ExternalSpeciesSummary[],
): BotanicalMatchOutcome {
  const target = normalizeBotanical(queryBotanicalName);
  const distinct: ExternalSpeciesSummary[] = [];
  const seenIds = new Set<number>();
  for (const summary of summaries) {
    if (!seenIds.has(summary.id)) {
      seenIds.add(summary.id);
      distinct.push(summary);
    }
  }
  if (distinct.length === 0) {
    return { state: "none" };
  }
  const exact = distinct.filter((summary) =>
    summary.scientificNames.some(
      (name) => normalizeBotanical(name) === target,
    ),
  );
  if (exact.length === 1) {
    return { state: "matched", selectedId: exact[0]!.id, matchedBy: "botanical" };
  }
  if (exact.length >= 2) {
    return { state: "needsSelection", candidates: exact };
  }
  return { state: "needsSelection", candidates: distinct };
}

/**
 * Duplicate annotation for external search results (data-model.md §2):
 * the retained provider ID wins first, then an exact normalized botanical
 * name match against any validated scientific name.
 */
export function findExternalDuplicate(
  summary: ExternalSpeciesSummary,
  locals: LocalSpeciesIdentity[],
): string | null {
  const retained = locals.find((local) => local.perenualId === summary.id);
  if (retained !== undefined) {
    return retained.id;
  }
  const names = new Set(summary.scientificNames.map(normalizeBotanical));
  const byName = locals.find((local) =>
    names.has(normalizeBotanical(local.botanicalName)),
  );
  return byName !== undefined ? byName.id : null;
}

/* ------------------------------------------------------------------ */
/* care-guide cadence fallback (proposal only)                         */
/* ------------------------------------------------------------------ */

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};

const UNIT_DAYS: Record<string, number> = { day: 1, week: 7, month: 30 };

function integerValue(token: string): number | undefined {
  if (/^\d+$/.test(token)) {
    const value = Number(token);
    return value >= 1 ? value : undefined;
  }
  return NUMBER_WORDS[token.toLowerCase()];
}

/**
 * Watering interval (days) from a care-guide cadence phrase. This is ONLY a
 * proposal fallback for when the structured benchmark is absent — the
 * provider's prose is never treated as an exact benchmark. The first
 * unambiguous cadence in the text wins ("about once a week" → 7); ranges
 * ("every 2–3 weeks") and unknown phrasings yield undefined.
 */
export function wateringIntervalFromText(text: string): number | undefined {
  const normalized = text.toLowerCase().replace(/\s+/g, " ");
  const candidates: { index: number; days: number }[] = [];
  const record = (
    match: RegExpExecArray | null,
    days: number | undefined,
  ): void => {
    if (match === null || days === undefined) return;
    const rounded = Math.round(days);
    if (rounded >= 1 && rounded <= 120) {
      candidates.push({ index: match.index, days: rounded });
    }
  };

  const word = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten)";
  const unit = "(day|week|month)";
  const per = "(?:a|an|per|each)";

  let match: RegExpExecArray | null;
  // "every 10 days", "every two weeks", "every month"
  const repeated = new RegExp(`\\bevery\\s+(${word})\\s+${unit}s?\\b`, "g");
  while ((match = repeated.exec(normalized)) !== null) {
    const count = integerValue(match[1]!);
    record(match, count === undefined ? undefined : count * UNIT_DAYS[match[2]!]!);
  }
  // "every other week" → half the cadence of a plain week
  const everyOther = new RegExp(`\\bevery\\s+other\\s+${unit}\\b`, "g");
  while ((match = everyOther.exec(normalized)) !== null) {
    record(match, 2 * UNIT_DAYS[match[1]!]!);
  }
  // "once a week", "one time per month"
  const once = new RegExp(
    `\\b(?:once|one\\s+time|1\\s+time)\\s+${per}\\s+${unit}\\b`,
    "g",
  );
  while ((match = once.exec(normalized)) !== null) {
    record(match, UNIT_DAYS[match[1]!]!);
  }
  // "twice a week", "twice per month"
  const twice = new RegExp(`\\btwice\\s+${per}\\s+${unit}\\b`, "g");
  while ((match = twice.exec(normalized)) !== null) {
    record(match, UNIT_DAYS[match[1]!]! / 2);
  }
  // "three times a week", "2 times per month"
  const times = new RegExp(`\\b(${word})\\s+times?\\s+${per}\\s+${unit}\\b`, "g");
  while ((match = times.exec(normalized)) !== null) {
    const count = integerValue(match[1]!);
    record(
      match,
      count === undefined ? undefined : UNIT_DAYS[match[2]!]! / count,
    );
  }
  // Adjectival cadences
  const adjectival: Record<string, number> = {
    daily: 1,
    weekly: 7,
    biweekly: 14,
    monthly: 30,
  };
  const byName = new RegExp(`\\b(${Object.keys(adjectival).join("|")})\\b`, "g");
  while ((match = byName.exec(normalized)) !== null) {
    record(match, adjectival[match[1]!]);
  }

  if (candidates.length === 0) return undefined;
  return candidates.reduce((first, entry) =>
    entry.index < first.index ? entry : first,
  ).days;
}

/** Interval implied by the care guide's watering prose, when unambiguous. */
export function careGuideWateringIntervalDays(
  guides: readonly CareGuideSection[],
): number | undefined {
  const wateringText = guides
    .filter((section) => section.type.trim().toLowerCase() === "watering")
    .map((section) => section.description)
    .join(" ");
  if (wateringText.trim().length === 0) return undefined;
  return wateringIntervalFromText(wateringText);
}

/* ------------------------------------------------------------------ */
/* starting-plan proposal (data-model.md §4)                            */
/* ------------------------------------------------------------------ */

/**
 * Starting Care Plan Proposal (data-model.md §4): the exact validated
 * provider interval when present (labeled "perenual"), otherwise an
 * unambiguous cadence read from the care guide's watering section (also
 * labeled "perenual" — still provider guidance), otherwise the clearly
 * labeled generic 14-day watering plan ("generic"). WATERING ONLY — no other
 * recurring activity is ever proposed by default; missing activities may be
 * added manually later. Confirmed before saving, never auto-applied.
 */
export interface StartingPlanProposal {
  externalId: number;
  wateringIntervalDays: number;
  origin: "perenual" | "generic";
  /** Watering is the only proposed recurring activity. */
  activities: readonly ["watering"];
}

export function proposalForDetails(
  details: PerenualSpeciesDetails,
  guides: readonly CareGuideSection[] = [],
): StartingPlanProposal {
  const exact = details.wateringIntervalDays;
  if (exact !== undefined) {
    return {
      externalId: details.externalId,
      wateringIntervalDays: exact,
      origin: "perenual",
      activities: ["watering"] as const,
    };
  }
  const fromGuide = careGuideWateringIntervalDays(guides);
  if (fromGuide !== undefined) {
    return {
      externalId: details.externalId,
      wateringIntervalDays: fromGuide,
      origin: "perenual",
      activities: ["watering"] as const,
    };
  }
  return {
    externalId: details.externalId,
    wateringIntervalDays: 14,
    origin: "generic",
    activities: ["watering"] as const,
  };
}
