/**
 * Export/backup format v2 (storage-export.md, spec US3 FR-015/FR-013).
 * v2 adds ONLY the validated definitions of external-only species
 * referenced by exported plants — never candidates, snapshots, connection
 * status, credentials, or settings. Import: schema-validate the COMPLETE
 * document BEFORE any mutation, replace-all after explicit confirmation,
 * recompute nextDue from the anchor (never trusted), and regenerate ids on
 * collision. Version 1 remains byte-compatible: unknown slugs degrade to
 * the species-unknown flow and any previously stored external-only species
 * is removed as part of the replace-all.
 */
import {
  db,
  careInfoRepository,
  careLogRepository,
  plantsRepository,
  speciesRepository,
  newId,
  type PlantActivityRow,
  type PlantRow,
  type SpeciesRow,
} from "./repositories";
import { anchorOf, isValidISODate, nextDueAt } from "../domain/schedule";
import {
  emitEnrichmentDiagnostics,
  type EnrichmentDiagnostics,
} from "../services/enrichment";
import type { ActivityType } from "./repositories";

export const BACKUP_FORMAT = "brunq2.0-backup";
/** Backup Document v2 (data-model §5): export writes 2, import accepts 1|2. */
export const BACKUP_VERSION = 2;

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ACTIVITY_TYPES: ActivityType[] = ["watering", "fertilizing", "repotting", "humidity"];

/** Availability budgets for untrusted backups (006); never silently truncate. */
export const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const MAX_BACKUP_PLANTS = 1_000;
const MAX_BACKUP_EXTERNAL_SPECIES = 1_000;
const MAX_BACKUP_LOGS_PER_PLANT = 10_000;
const MAX_BACKUP_TOTAL_LOGS = 50_000;
const MAX_BACKUP_ID_LENGTH = 128;
const MAX_BACKUP_EXTERNAL_NAME_LENGTH = 200;
const MAX_BACKUP_ALIASES = 50;
const MAX_BACKUP_SOURCE_NOTE_LENGTH = 1_000;
const MAX_BACKUP_EXPORTED_AT_LENGTH = 64;
const MAX_BACKUP_NOTE_LENGTH = 500;

export interface BackupActivity {
  type: ActivityType;
  intervalDays: number;
  lastCompletedAt: string | null;
  nextDueAt: string;
}

export interface BackupPlant {
  id: string;
  speciesId: string | null;
  displayName?: string;
  location?: string;
  addedAt: string;
  activities: BackupActivity[];
  logEntries: { id: string; type: ActivityType; completedAt: string; note?: string }[];
}

/** Copy-allowlisted external-only species definition (data-model §5). */
export interface BackupExternalSpecies {
  id: string;
  selectedPerenualId: number;
  commonName: string;
  botanicalName: string;
  aliases: string[];
  careBaseline: SpeciesRow["careBaseline"];
  baselineOrigin: "perenual" | "generic";
  sourceNote: string;
  catalogOrigin: "perenual";
}

export interface BackupDocument {
  format: typeof BACKUP_FORMAT;
  version: 1 | 2;
  exportedAt: string;
  plants: BackupPlant[];
  /** Required in v2 (empty when no exported plant references one). */
  externalSpecies?: BackupExternalSpecies[];
}

export type ImportValidation =
  | { ok: true; document: BackupDocument }
  | { ok: false; error: string };

/* ------------------------------------------------------------------ */
/* export                                                              */
/* ------------------------------------------------------------------ */

/**
 * data-model §2 — an external-only catalog row carries the explicit
 * `catalogOrigin: "perenual"` marker. A catalogOrigin-missing row means a
 * BUNDLED seed row (compatibility rule), even if its id happens to use the
 * `perenual:` shape — such an out-of-band row is therefore NOT part of the
 * external set (never exported, never deleted by an import replace-all).
 */
function isExternalOnlyRow(row: SpeciesRow): boolean {
  return row.catalogOrigin === "perenual";
}

/** Builds one validated v2 external definition from a local row. */
function toBackupExternalSpecies(row: SpeciesRow): BackupExternalSpecies {
  const selectedPerenualId = row.perenual?.selectedId;
  const expectedId = `perenual:${selectedPerenualId}`;
  if (
    typeof selectedPerenualId !== "number" ||
    !Number.isSafeInteger(selectedPerenualId) ||
    selectedPerenualId < 1 ||
    row.id !== expectedId
  ) {
    throw new Error(
      `Cannot export external species ${row.id}: its retained Perenual id must be a positive safe integer matching the local id.`,
    );
  }
  if (row.baselineOrigin === "perenual" || row.baselineOrigin === "generic") {
    // Copy the ALLOWLIST only (id, names, aliases, baseline, origin, note).
    return {
      id: row.id,
      selectedPerenualId,
      commonName: row.commonName,
      botanicalName: row.botanicalName,
      aliases: [...row.aliases],
      careBaseline: {
        ...row.careBaseline,
      },
      baselineOrigin: row.baselineOrigin,
      sourceNote: row.sourceNote,
      catalogOrigin: "perenual",
    };
  }
  throw new Error(
    `Cannot export external species ${row.id}: baselineOrigin "bundled" is invalid for an external-only record.`,
  );
}

export async function exportCollection(): Promise<BackupDocument> {
  const plants = await plantsRepository.list();
  const backupPlants: BackupPlant[] = [];
  for (const plant of plants) {
    const logEntries = await careLogRepository.byPlant(plant.id);
    backupPlants.push({
      id: plant.id,
      speciesId: plant.speciesId,
      ...(plant.displayName !== undefined ? { displayName: plant.displayName } : {}),
      ...(plant.location !== undefined ? { location: plant.location } : {}),
      addedAt: plant.addedAt,
      activities: plant.activities.map((activity) => ({
        type: activity.type,
        intervalDays: activity.intervalDays,
        lastCompletedAt: activity.lastCompletedAt,
        nextDueAt: activity.nextDueAt,
      })),
      logEntries: logEntries.map((entry) => ({
        id: entry.id,
        type: entry.type,
        completedAt: entry.completedAt,
        ...(entry.note !== undefined ? { note: entry.note } : {}),
      })),
    });
  }

  // v2: ONLY the external definitions referenced by at least one exported
  // plant — never the entire species table (export rules 1–3).
  const allSpecies = await speciesRepository.all();
  const externalById = new Map(
    allSpecies.filter(isExternalOnlyRow).map((row) => [row.id, row]),
  );
  const referencedExternalIds = new Set<string>();
  for (const plant of backupPlants) {
    if (plant.speciesId !== null && isExternalOnlyReference(plant.speciesId)) {
      referencedExternalIds.add(plant.speciesId);
    }
  }
  const externalSpecies: BackupExternalSpecies[] = [];
  for (const id of referencedExternalIds) {
    const row = externalById.get(id);
    if (row === undefined) {
      throw new Error(
        `Cannot export plant reference ${id}: no external-only species definition exists on this device.`,
      );
    }
    externalSpecies.push(toBackupExternalSpecies(row));
  }

  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    plants: backupPlants,
    externalSpecies,
  };
}

/** Any provider-namespaced reference must resolve to a validated definition.
 *  Recognizing the prefix (rather than only digits) ensures malformed or unsafe
 *  identities are rejected instead of silently degrading to species-unknown. */
function isExternalOnlyReference(speciesId: string): boolean {
  return speciesId.startsWith("perenual:");
}

export function backupToJson(document: BackupDocument): string {
  return JSON.stringify(document, null, 2);
}

/** Frictionless backup file for the user (FR-013). */
export function downloadBackup(document: BackupDocument): void {
  const blob = new Blob([backupToJson(document)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = `brunq-backup-${document.exportedAt.slice(0, 10)}.json`;
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------------ */
/* validation (full pass BEFORE any mutation — rule 2)                 */
/* ------------------------------------------------------------------ */

export function validateBackup(raw: unknown): ImportValidation {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: "Not a valid brunq backup file (root is not an object)." };
  }
  const doc = raw as Record<string, unknown>;
  if (doc.format !== BACKUP_FORMAT) {
    return { ok: false, error: `format: expected "${BACKUP_FORMAT}".` };
  }
  // v2 import (data-model §5) accepts BOTH 1 and 2; anything else is rejected.
  if (doc.version !== 1 && doc.version !== 2) {
    return { ok: false, error: "version: expected 1 or 2." };
  }
  if (
    typeof doc.exportedAt !== "string" ||
    doc.exportedAt.length > MAX_BACKUP_EXPORTED_AT_LENGTH ||
    !ISO_DATETIME.test(doc.exportedAt)
  ) {
    return { ok: false, error: "exportedAt: not a bounded ISO datetime string." };
  }
  if (!Array.isArray(doc.plants)) {
    return { ok: false, error: "plants: expected an array." };
  }
  if (doc.plants.length > MAX_BACKUP_PLANTS) {
    return { ok: false, error: `plants: at most ${MAX_BACKUP_PLANTS} plants are allowed.` };
  }

  const seenLogIds = new Set<string>();
  const seenPlantIds = new Set<string>();
  const backupPlants: BackupPlant[] = [];

  for (let index = 0; index < doc.plants.length; index++) {
    const parsed = parsePlant(doc.plants[index], index, seenLogIds, seenPlantIds);
    if (typeof parsed === "string") {
      return { ok: false, error: parsed };
    }
    backupPlants.push(parsed);
  }

  // v2: externalSpecies is REQUIRED (possibly empty) and every entry is
  // validated, with every external-only plant reference resolved, BEFORE
  // any mutation happens (import rules 1–2).
  const externalSpecies: BackupExternalSpecies[] = [];
  if (doc.version === 2) {
    if (!Array.isArray(doc.externalSpecies)) {
      return { ok: false, error: "externalSpecies: expected an array for a version 2 backup." };
    }
    if (doc.externalSpecies.length > MAX_BACKUP_EXTERNAL_SPECIES) {
      return {
        ok: false,
        error: `externalSpecies: at most ${MAX_BACKUP_EXTERNAL_SPECIES} definitions are allowed.`,
      };
    }
    const seenExternalIds = new Set<string>();
    for (let index = 0; index < doc.externalSpecies.length; index++) {
      const parsed = parseExternalSpecies(doc.externalSpecies[index], index, seenExternalIds);
      if (typeof parsed === "string") {
        return { ok: false, error: parsed };
      }
      externalSpecies.push(parsed);
    }
    for (const backupPlant of backupPlants) {
      if (
        backupPlant.speciesId !== null &&
        isExternalOnlyReference(backupPlant.speciesId) &&
        !externalSpecies.some((entry) => entry.id === backupPlant.speciesId)
      ) {
        return {
          ok: false,
          error: `plants: external-only reference "${backupPlant.speciesId}" does not resolve to an exported external species definition.`,
        };
      }
    }
  }

  const document: BackupDocument = {
    format: BACKUP_FORMAT,
    version: doc.version,
    exportedAt: doc.exportedAt,
    plants: backupPlants,
  };
  if (doc.version === 2) {
    document.externalSpecies = externalSpecies;
  }
  return { ok: true, document };
}

/**
 * v2 external definition validation (data-model §5): ALL nine allowlisted
 * fields with field-specific errors that contain no credential or sensitive
 * value.
 */
function parseExternalSpecies(
  raw: unknown,
  index: number,
  seenExternalIds: Set<string>,
): BackupExternalSpecies | string {
  if (typeof raw !== "object" || raw === null) {
    return `externalSpecies[${index}]: expected an object.`;
  }
  const entry = raw as Record<string, unknown>;
  const field = (name: string): string => `externalSpecies[${index}].${name}`;

  const selectedPerenualId = entry.selectedPerenualId;
  if (
    typeof selectedPerenualId !== "number" ||
    !Number.isSafeInteger(selectedPerenualId) ||
    selectedPerenualId < 1
  ) {
    return `${field("selectedPerenualId")}: must be a positive safe integer.`;
  }
  if (typeof entry.id !== "string" || entry.id !== `perenual:${selectedPerenualId}`) {
    return `${field("id")}: must be "perenual:${selectedPerenualId}", matching selectedPerenualId.`;
  }
  if (seenExternalIds.has(entry.id)) {
    return `${field("id")}: external species definitions must be unique within the document.`;
  }
  seenExternalIds.add(entry.id);
  if (
    typeof entry.commonName !== "string" ||
    entry.commonName.trim().length === 0 ||
    entry.commonName.length > MAX_BACKUP_EXTERNAL_NAME_LENGTH
  ) {
    return `${field("commonName")}: must be a non-empty string of at most ${MAX_BACKUP_EXTERNAL_NAME_LENGTH} characters.`;
  }
  if (
    typeof entry.botanicalName !== "string" ||
    entry.botanicalName.trim().length === 0 ||
    entry.botanicalName.length > MAX_BACKUP_EXTERNAL_NAME_LENGTH
  ) {
    return `${field("botanicalName")}: must be a non-empty string of at most ${MAX_BACKUP_EXTERNAL_NAME_LENGTH} characters.`;
  }
  if (
    !Array.isArray(entry.aliases) ||
    entry.aliases.length > MAX_BACKUP_ALIASES ||
    entry.aliases.some(
      (alias) =>
        typeof alias !== "string" ||
        alias.length > MAX_BACKUP_EXTERNAL_NAME_LENGTH,
    )
  ) {
    return `${field("aliases")}: must contain at most ${MAX_BACKUP_ALIASES} strings of ${MAX_BACKUP_EXTERNAL_NAME_LENGTH} characters each.`;
  }
  // careBaseline keeps its existing constraints; the watering interval must
  // be an exact integer 1–120, fertilizing 7–365, repotting 180–730, and
  // humidityCare one of the three baseline values.
  if (typeof entry.careBaseline !== "object" || entry.careBaseline === null) {
    return `${field("careBaseline")}: expected an object.`;
  }
  const baseline = entry.careBaseline as Record<string, unknown>;
  if (
    typeof baseline.wateringIntervalDays !== "number" ||
    !Number.isInteger(baseline.wateringIntervalDays) ||
    baseline.wateringIntervalDays < 1 ||
    baseline.wateringIntervalDays > 120
  ) {
    return `${field("careBaseline")}.wateringIntervalDays: must be an integer from 1 to 120.`;
  }
  if (baseline.fertilizingIntervalDays !== undefined) {
    const value = baseline.fertilizingIntervalDays;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 7 || value > 365) {
      return `${field("careBaseline")}.fertilizingIntervalDays: must be an integer from 7 to 365.`;
    }
  }
  if (baseline.repottingIntervalDays !== undefined) {
    const value = baseline.repottingIntervalDays;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 180 || value > 730) {
      return `${field("careBaseline")}.repottingIntervalDays: must be an integer from 180 to 730.`;
    }
  }
  if (
    baseline.humidityCare !== undefined &&
    baseline.humidityCare !== "none" &&
    baseline.humidityCare !== "occasionalMist" &&
    baseline.humidityCare !== "pebble_tray"
  ) {
    return `${field("careBaseline")}.humidityCare: must be "none", "occasionalMist" or "pebble_tray".`;
  }
  if (entry.baselineOrigin !== "perenual" && entry.baselineOrigin !== "generic") {
    return `${field("baselineOrigin")}: must be "perenual" or "generic" for an external-only record.`;
  }
  if (
    typeof entry.sourceNote !== "string" ||
    entry.sourceNote.trim().length === 0 ||
    entry.sourceNote.length > MAX_BACKUP_SOURCE_NOTE_LENGTH
  ) {
    return `${field("sourceNote")}: must be a non-empty public source note of at most ${MAX_BACKUP_SOURCE_NOTE_LENGTH} characters.`;
  }
  if (entry.catalogOrigin !== "perenual") {
    return `${field("catalogOrigin")}: must be "perenual".`;
  }
  // Allowlisted reconstruction only: the nine entry fields plus the
  // explicitly validated constrained baseline keys — unknown INNER keys of
  // the careBaseline object are stripped and cannot ride into restored rows.
  return {
    id: entry.id,
    selectedPerenualId,
    commonName: entry.commonName,
    botanicalName: entry.botanicalName,
    aliases: [...(entry.aliases as string[])],
    careBaseline: {
      wateringIntervalDays: baseline.wateringIntervalDays as number,
      ...(baseline.fertilizingIntervalDays !== undefined
        ? { fertilizingIntervalDays: baseline.fertilizingIntervalDays as number }
        : {}),
      ...(baseline.repottingIntervalDays !== undefined
        ? { repottingIntervalDays: baseline.repottingIntervalDays as number }
        : {}),
      ...(baseline.humidityCare !== undefined
        ? {
            humidityCare: baseline.humidityCare as
              | "none"
              | "occasionalMist"
              | "pebble_tray",
          }
        : {}),
    } as SpeciesRow["careBaseline"],
    baselineOrigin: entry.baselineOrigin,
    sourceNote: entry.sourceNote,
    catalogOrigin: "perenual",
  };
}

function parsePlant(
  rawPlant: unknown,
  index: number,
  seenLogIds: Set<string>,
  seenPlantIds: Set<string>,
): BackupPlant | string {
  if (typeof rawPlant !== "object" || rawPlant === null) {
    return `plants[${index}]: expected an object.`;
  }
  const plant = rawPlant as Record<string, unknown>;
  const field = (name: string): string => `plants[${index}].${name}`;

  if (
    typeof plant.id !== "string" ||
    plant.id.length === 0 ||
    plant.id.length > MAX_BACKUP_ID_LENGTH
  ) {
    return `${field("id")}: must be a non-empty string of at most ${MAX_BACKUP_ID_LENGTH} characters.`;
  }
  if (seenPlantIds.has(plant.id)) {
    return `${field("id")}: plant ids must be unique within the document.`;
  }
  seenPlantIds.add(plant.id);
  if (
    plant.speciesId !== null &&
    (typeof plant.speciesId !== "string" ||
      plant.speciesId.length === 0 ||
      plant.speciesId.length > MAX_BACKUP_ID_LENGTH)
  ) {
    return `${field("speciesId")}: must be null or a bounded species slug string.`;
  }
  if (typeof plant.addedAt !== "string" || !isValidISODate(plant.addedAt)) {
    return `${field("addedAt")}: must be a real ISO date "YYYY-MM-DD".`;
  }
  const addedAt = plant.addedAt;
  if (plant.displayName !== undefined && (typeof plant.displayName !== "string" || plant.displayName.length > 60)) {
    return `${field("displayName")}: must be a string of at most 60 characters.`;
  }
  if (plant.location !== undefined && (typeof plant.location !== "string" || plant.location.length > 60)) {
    return `${field("location")}: must be a string of at most 60 characters.`;
  }
  if (!Array.isArray(plant.activities)) {
    return `${field("activities")}: expected an array.`;
  }
  if (
    plant.activities.length < 1 ||
    plant.activities.length > ACTIVITY_TYPES.length
  ) {
    return `${field("activities")}: expected between 1 and ${ACTIVITY_TYPES.length} activities.`;
  }
  const activities: BackupActivity[] = [];
  const activityTypes = new Set<ActivityType>();
  for (let a = 0; a < plant.activities.length; a++) {
    const activityField = field(`activities[${a}]`);
    const parsedActivity = parseActivity(plant.activities[a], activityField);
    if (parsedActivity !== null) return parsedActivity;
    const activity = plant.activities[a] as BackupActivity;
    if (activityTypes.has(activity.type)) {
      return `${activityField}.type: activity types must be unique per plant.`;
    }
    activityTypes.add(activity.type);
    try {
      const recomputed = nextDueAt(anchorOf(activity, addedAt), activity.intervalDays);
      if (!isValidISODate(recomputed)) {
        return `${activityField}.intervalDays: produces an unsupported due date.`;
      }
    } catch {
      return `${activityField}.intervalDays: produces an unsupported due date.`;
    }
    activities.push(activity);
  }
  if (activityTypes.has("watering") === false) {
    return `${field("activities")}: exactly one watering activity is required.`;
  }
  if (!Array.isArray(plant.logEntries)) {
    return `${field("logEntries")}: expected an array.`;
  }
  if (plant.logEntries.length > MAX_BACKUP_LOGS_PER_PLANT) {
    return `${field("logEntries")}: at most ${MAX_BACKUP_LOGS_PER_PLANT} entries are allowed per plant.`;
  }
  const logEntries: NonNullable<BackupPlant["logEntries"]> = [];
  for (let l = 0; l < plant.logEntries.length; l++) {
    const parsedEntry = parseLogEntry(plant.logEntries[l], `${field(`logEntries[${l}]`)}`, seenLogIds);
    if (typeof parsedEntry === "string") return parsedEntry;
    logEntries.push(parsedEntry);
  }
  return {
    id: plant.id,
    speciesId: plant.speciesId as string | null,
    ...(typeof plant.displayName === "string" ? { displayName: plant.displayName } : {}),
    ...(typeof plant.location === "string" ? { location: plant.location } : {}),
    addedAt,
    activities,
    logEntries,
  };
}

function parseActivity(raw: unknown, field: string): string | null {
  if (typeof raw !== "object" || raw === null) return `${field}: expected an object.`;
  const activity = raw as Record<string, unknown>;
  if (
    typeof activity.type !== "string" ||
    !ACTIVITY_TYPES.includes(activity.type as ActivityType)
  ) {
    return `${field}.type: unknown activity type.`;
  }
  if (
    typeof activity.intervalDays !== "number" ||
    !Number.isSafeInteger(activity.intervalDays) ||
    activity.intervalDays < 1
  ) {
    return `${field}.intervalDays: must be a safe integer ≥ 1.`;
  }
  if (
    activity.lastCompletedAt !== null &&
    (typeof activity.lastCompletedAt !== "string" || !isValidISODate(activity.lastCompletedAt))
  ) {
    return `${field}.lastCompletedAt: must be null or a real ISO date.`;
  }
  if (typeof activity.nextDueAt !== "string" || !isValidISODate(activity.nextDueAt)) {
    return `${field}.nextDueAt: must be a real ISO date.`;
  }
  return null;
}

function parseLogEntry(
  raw: unknown,
  field: string,
  seenLogIds: Set<string>,
): { id: string; type: ActivityType; completedAt: string; note?: string } | string {
  if (typeof raw !== "object" || raw === null) return `${field}: expected an object.`;
  const entry = raw as Record<string, unknown>;
  if (
    typeof entry.id !== "string" ||
    entry.id.length === 0 ||
    entry.id.length > MAX_BACKUP_ID_LENGTH
  ) {
    return `${field}.id: must be a non-empty string of at most ${MAX_BACKUP_ID_LENGTH} characters.`;
  }
  if (seenLogIds.has(entry.id)) {
    return `${field}.id: log entries must be unique within the document.`;
  }
  if (seenLogIds.size >= MAX_BACKUP_TOTAL_LOGS) {
    return `${field}.id: the document exceeds the ${MAX_BACKUP_TOTAL_LOGS}-entry limit.`;
  }
  seenLogIds.add(entry.id);
  if (typeof entry.type !== "string" || !ACTIVITY_TYPES.includes(entry.type as ActivityType)) {
    return `${field}.type: unknown activity type.`;
  }
  if (typeof entry.completedAt !== "string" || !isValidISODate(entry.completedAt)) {
    return `${field}.completedAt: must be a real ISO date.`;
  }
  if (
    entry.note !== undefined &&
    (typeof entry.note !== "string" || entry.note.length > MAX_BACKUP_NOTE_LENGTH)
  ) {
    return `${field}.note: must be a string of at most ${MAX_BACKUP_NOTE_LENGTH} characters or omitted.`;
  }
  return {
    id: entry.id,
    type: entry.type as ActivityType,
    completedAt: entry.completedAt,
    ...(typeof entry.note === "string" ? { note: entry.note } : {}),
  };
}

/** Human entry point: validate from a JSON string with safe errors. */
export function validateBackupJson(text: string): ImportValidation {
  // Blob uses the same UTF-8 byte semantics as a selected backup File. The
  // guard runs before JSON.parse so oversized input cannot allocate an AST.
  if (new Blob([text]).size > MAX_BACKUP_BYTES) {
    return { ok: false, error: "Backup exceeds the 10 MiB size limit." };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    return { ok: false, error: "Not valid JSON." };
  }
  return validateBackup(parsed);
}

/* ------------------------------------------------------------------ */
/* import — replace-all (rule 3)                                       */
/* ------------------------------------------------------------------ */

/**
 * Caller flow: parse → validateBackupJson → explicit ConfirmDialog
 * (destructive, second step) → this function. This function re-runs the
 * full validation pass so NO path can mutate on an invalid document; the
 * single sanitized importBackup event covers validation failures (next
 * action "checkBackup") and transaction failures ("checkStorage") alike.
 */
export async function importBackup(
  document: BackupDocument,
  options: { diagnostics?: EnrichmentDiagnostics } = {},
): Promise<number> {
  const emitEvent = options.diagnostics ?? emitEnrichmentDiagnostics;
  const validation = validateBackup(document);
  if (!validation.ok) {
    emitEvent({
      operation: "importBackup",
      outcome: "failure",
      at: new Date().toISOString(),
      code: "invalidBackup",
      nextAction: "checkBackup",
    });
    throw new Error(validation.error);
  }
  const validated = validation.document;

  const knownSlugs = new Set((await speciesRepository.all()).map((row) => row.id));
  const existingLogIds = new Set<string>();
  for (const entry of await db.careLog.toArray()) existingLogIds.add(entry.id);

  const usedLogIds = new Set<string>();
  const restored: { plant: PlantRow; logs: { id: string; type: ActivityType; completedAt: string; note?: string }[] }[] = [];

  for (const backupPlant of validated.plants) {
    const activities: PlantActivityRow[] = backupPlant.activities.map((activity) => {
      const anchor = anchorOf(
        { lastCompletedAt: activity.lastCompletedAt },
        backupPlant.addedAt,
      );
      return {
        type: activity.type,
        intervalDays: activity.intervalDays,
        lastCompletedAt: activity.lastCompletedAt,
        // Rule 4: NEVER trust the file's nextDue — recompute canonically.
        nextDueAt: nextDueAt(anchor, activity.intervalDays),
      };
    });

    const logs: { id: string; type: ActivityType; completedAt: string; note?: string }[] = [];
    for (const entry of backupPlant.logEntries) {
      const id =
        existingLogIds.has(entry.id) || usedLogIds.has(entry.id)
          ? newId() // rule 5/6: regenerate on collision
          : entry.id;
      usedLogIds.add(id);
      existingLogIds.add(id);
      logs.push({ ...entry, id });
    }

    // External-only references were fully resolved by validation for v2;
    // v1 keeps the tolerant join: unknown slug degrades to species-unknown.
    let speciesId: string | null;
    if (
      backupPlant.speciesId !== null &&
      isExternalOnlyReference(backupPlant.speciesId) &&
      validated.version === 2
    ) {
      speciesId = backupPlant.speciesId;
    } else {
      speciesId =
        backupPlant.speciesId !== null && knownSlugs.has(backupPlant.speciesId)
          ? backupPlant.speciesId
          : null;
    }

    restored.push({
      plant: {
        id: backupPlant.id,
        speciesId,
        ...(backupPlant.displayName !== undefined
          ? { displayName: backupPlant.displayName }
          : {}),
        ...(backupPlant.location !== undefined
          ? { location: backupPlant.location }
          : {}),
        addedAt: backupPlant.addedAt,
        activities,
      },
      logs,
    });
  }

  // External-only definitions arrive BEFORE plant references resolve. Their
  // match metadata is reconstructed (matched/external); candidates and
  // snapshots are never restored, so the identity is re-retrievable after
  // the user configures enrichment on the new device.
  const isV2 = validated.version === 2;
  const restoredExternalSpecies: SpeciesRow[] = isV2
    ? (validated.externalSpecies ?? []).map((entry) => {
        const speciesRow: SpeciesRow = {
          id: entry.id,
          commonName: entry.commonName,
          botanicalName: entry.botanicalName,
          aliases: [...entry.aliases],
          careBaseline: { ...entry.careBaseline },
          sourceNote: entry.sourceNote,
          catalogOrigin: "perenual",
          baselineOrigin: entry.baselineOrigin,
          perenual: {
            state: "matched",
            selectedId: entry.selectedPerenualId,
            candidates: [],
            matchedBy: "external",
            checkedAt: new Date().toISOString(),
          },
        };
        return speciesRow;
      })
    : [];

  try {
    // Rule 3: ONE transaction covering species, plants, care logs, AND care
    // info — plans, history, external identity, and the cache move together.
    await db.transaction("rw", db.species, db.plants, db.careLog, db.careInfo, async () => {
      // Replace the EXTERNAL-ONLY species set (v2: with the validated
      // imported definitions before plant refs resolve; v1: just removed).
      // Bundled records are never deleted or reseeded.
      const externalIds: string[] = [];
      for (const row of await db.species.toArray()) {
        if (isExternalOnlyRow(row)) externalIds.push(row.id);
      }
      for (const id of externalIds) {
        await db.species.delete(id);
      }
      if (isV2) {
        for (const row of restoredExternalSpecies) {
          await db.species.put(row);
        }
      }
      await careInfoRepository.clear(); // atomic with the import (rule 3)
      await db.careLog.clear();
      await db.plants.clear();
      for (const { plant, logs } of restored) {
        await db.plants.add(plant);
        for (const entry of logs) {
          await db.careLog.add({ ...entry, plantId: plant.id });
        }
      }
    });
  } catch (error: unknown) {
    void error;
    emitEvent({
      operation: "importBackup",
      outcome: "failure",
      at: new Date().toISOString(),
      code: "storage",
      nextAction: "checkStorage",
    });
    throw error;
  }

  emitEvent({
    operation: "importBackup",
    outcome: "success",
    at: new Date().toISOString(),
    nextAction: "none",
  });
  return restored.length;
}
