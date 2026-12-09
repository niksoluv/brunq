/**
 * Export/backup format v1 (contracts/export-format.md, FR-013).
 * Import: schema-validate BEFORE any mutation, replace-all after explicit
 * confirmation, recompute nextDue from the anchor (never trusted), and
 * regenerate ids on collision.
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
} from "./repositories";
import { anchorOf, nextDueAt } from "../domain/schedule";
import type { ActivityType } from "./repositories";

export const BACKUP_FORMAT = "brunq2.0-backup";
export const BACKUP_VERSION = 1;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const ACTIVITY_TYPES: ActivityType[] = ["watering", "fertilizing", "repotting", "humidity"];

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

export interface BackupDocument {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  plants: BackupPlant[];
}

export type ImportValidation =
  | { ok: true; document: BackupDocument }
  | { ok: false; error: string };

/* ------------------------------------------------------------------ */
/* export                                                              */
/* ------------------------------------------------------------------ */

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
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    plants: backupPlants,
  };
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
    return { ok: false, error: `format: expected "${BACKUP_FORMAT}", got ${JSON.stringify(doc.format)}.` };
  }
  if (doc.version !== BACKUP_VERSION) {
    return { ok: false, error: `version: expected ${BACKUP_VERSION}, got ${JSON.stringify(doc.version)}.` };
  }
  if (typeof doc.exportedAt !== "string" || !ISO_DATETIME.test(doc.exportedAt)) {
    return { ok: false, error: "exportedAt: not an ISO datetime string." };
  }
  if (!Array.isArray(doc.plants)) {
    return { ok: false, error: "plants: expected an array." };
  }

  const seenLogIds = new Set<string>();
  const backupPlants: BackupPlant[] = [];

  for (let index = 0; index < doc.plants.length; index++) {
    const parsed = parsePlant(doc.plants[index], index, seenLogIds);
    if (typeof parsed === "string") {
      return { ok: false, error: parsed };
    }
    backupPlants.push(parsed);
  }
  return { ok: true, document: { ...doc, plants: backupPlants } as BackupDocument };
}

function parsePlant(
  rawPlant: unknown,
  index: number,
  seenLogIds: Set<string>,
): BackupPlant | string {
  if (typeof rawPlant !== "object" || rawPlant === null) {
    return `plants[${index}]: expected an object.`;
  }
  const plant = rawPlant as Record<string, unknown>;
  const field = (name: string): string => `plants[${index}].${name}`;

  if (typeof plant.id !== "string" || plant.id.length === 0) {
    return `${field("id")}: must be a non-empty string.`;
  }
  if (plant.speciesId !== null && (typeof plant.speciesId !== "string" || plant.speciesId.length === 0)) {
    return `${field("speciesId")}: must be null or a species slug string.`;
  }
  if (typeof plant.addedAt !== "string" || !ISO_DATE.test(plant.addedAt)) {
    return `${field("addedAt")}: must be an ISO date "YYYY-MM-DD".`;
  }
  if (plant.displayName !== undefined && (typeof plant.displayName !== "string" || plant.displayName.length > 60)) {
    return `${field("displayName")}: must be a string of at most 60 characters.`;
  }
  if (plant.location !== undefined && (typeof plant.location !== "string" || plant.location.length > 60)) {
    return `${field("location")}: must be a string of at most 60 characters.`;
  }
  if (!Array.isArray(plant.activities)) {
    return `${field("activities")}: expected an array.`;
  }
  const activities: BackupActivity[] = [];
  for (let a = 0; a < plant.activities.length; a++) {
    const parsedActivity = parseActivity(plant.activities[a], `${field(`activities[${a}]`)}`);
    if (parsedActivity !== null) return parsedActivity;
    activities.push(plant.activities[a] as BackupActivity);
  }
  if (!Array.isArray(plant.logEntries)) {
    return `${field("logEntries")}: expected an array.`;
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
    addedAt: plant.addedAt,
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
    !Number.isInteger(activity.intervalDays) ||
    activity.intervalDays < 1
  ) {
    return `${field}.intervalDays: must be an integer ≥ 1.`;
  }
  if (activity.lastCompletedAt !== null && (typeof activity.lastCompletedAt !== "string" || !ISO_DATE.test(activity.lastCompletedAt))) {
    return `${field}.lastCompletedAt: must be null or an ISO date.`;
  }
  if (typeof activity.nextDueAt !== "string" || !ISO_DATE.test(activity.nextDueAt)) {
    return `${field}.nextDueAt: must be an ISO date.`;
  }
  return null;
}

function parseLogEntry(
  raw: unknown,
  field: string,
  seenLogIds: Set<string>,
): { id: string; type: ActivityType; completedAt: string; note?: string } | string {  if (typeof raw !== "object" || raw === null) return `${field}: expected an object.`;
  const entry = raw as Record<string, unknown>;
  if (typeof entry.id !== "string" || entry.id.length === 0) {
    return `${field}.id: must be a non-empty string.`;
  }
  if (seenLogIds.has(entry.id)) {
    return `${field}.id: log entries must be unique within the document.`;
  }
  seenLogIds.add(entry.id);
  if (typeof entry.type !== "string" || !ACTIVITY_TYPES.includes(entry.type as ActivityType)) {
    return `${field}.type: unknown activity type.`;
  }
  if (typeof entry.completedAt !== "string" || !ISO_DATE.test(entry.completedAt)) {
    return `${field}.completedAt: must be an ISO date.`;
  }
  if (entry.note !== undefined && typeof entry.note !== "string") {
    return `${field}.note: must be a string or omitted.`;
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
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error: unknown) {
    return {
      ok: false,
      error: `Not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  return validateBackup(parsed);
}

/* ------------------------------------------------------------------ */
/* import — replace-all (rule 3)                                       */
/* ------------------------------------------------------------------ */

/**
 * Caller flow (T035): parse → validateBackupJson → explicit ConfirmDialog
 * (destructive, second step) → this function. Nothing here mutates before
 * the caller's confirmation.
 */
export async function importBackup(document: BackupDocument): Promise<number> {
  const knownSlugs = new Set((await speciesRepository.all()).map((row) => row.id));
  const existingLogIds = new Set<string>();
  for (const entry of await db.careLog.toArray()) existingLogIds.add(entry.id);

  const usedLogIds = new Set<string>();
  const restored: { plant: PlantRow; logs: { id: string; type: ActivityType; completedAt: string; note?: string }[] }[] = [];

  for (const backupPlant of document.plants) {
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

    restored.push({
      plant: {
        id: backupPlant.id,
        // Tolerant join: unknown slug degrades to species-unknown (generic).
        speciesId:
          backupPlant.speciesId !== null && knownSlugs.has(backupPlant.speciesId)
            ? backupPlant.speciesId
            : null,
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

  // Rule 3: replace-all in one transaction — plans and history move together.
  await db.transaction("rw", db.plants, db.careLog, async () => {
    await db.careLog.clear();
    await db.plants.clear();
    for (const { plant, logs } of restored) {
      await db.plants.add(plant);
      for (const entry of logs) {
        await db.careLog.add({ ...entry, plantId: plant.id });
      }
    }
  });

  // The careInfo cache carries no user intent (refetchable) — drop it.
  await careInfoRepository.clear();

  return restored.length;
}
