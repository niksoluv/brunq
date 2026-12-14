/**
 * Pure scheduling rules — the single source of scheduling truth
 * (contracts/domain-api.md). No I/O, no Dexie, no React imports; this
 * module is the TDD target (tests/unit/schedule.test.ts, written first).
 *
 * Recurrence rule of the whole app: nextDue = (lastCompletedAt ?? addedAt)
 * + intervalDays, in local calendar days. One constant interval per
 * activity — no automatic seasonal adjustment (spec Clarifications Q1).
 */
import { addDays, format, parseISO } from "date-fns";
import type {
  ActivityState,
  ActivityType,
  Adjustment,
  DueState,
  HumidityCare,
  ISODate,
  SpeciesBaseline,
} from "./types";

export type {
  ActivityState,
  ActivityType,
  Adjustment,
  DueState,
  HumidityCare,
  ISODate,
  SpeciesBaseline,
} from "./types";

/** Interval (in days) of the humidity activity when the baseline opts into
 *  it via occasionalMist or pebble_tray (domain contract §1). */
const HUMIDITY_INTERVAL_DAYS = 7;

/**
 * Per-activity interval bounds for user adjustments (007 design fixes;
 * UX-05). There is deliberately no universal cap: generated repotting
 * baselines live in 180–730 days, so a repotting adjustment must accept
 * those; the other activities stay within one year. Bounds are validated
 * at the UI/service edges; the domain rules themselves stay ≥ 1.
 */
export const MAX_INTERVAL_DAYS: Record<ActivityType, number> = {
  watering: 365,
  fertilizing: 365,
  repotting: 730,
  humidity: 365,
};

/** ISO dates compare lexicographically as strings — YYYY-MM-DD is
 *  order-safe without any Date arithmetic (domain contract §4). */

export function nextDueAt(anchor: ISODate, intervalDays: number): ISODate {
  if (!Number.isInteger(intervalDays) || intervalDays < 1) {
    throw new Error(`intervalDays must be a positive integer, got ${intervalDays}`);
  }
  // parseISO + addDays keeps local calendar-day arithmetic DST-safe.
  return format(addDays(parseISO(anchor), intervalDays), "yyyy-MM-dd");
}

export function anchorOf(
  state: Pick<ActivityState, "lastCompletedAt">,
  addedAt: ISODate,
): ISODate {
  return state.lastCompletedAt ?? addedAt;
}

export function dueState(state: ActivityState, today: ISODate): DueState {
  if (state.nextDueAt < today) return "overdue";
  if (state.nextDueAt === today) return "due_today";
  return "upcoming";
}

/**
 * The collection-card activity (007 UX-13): the plant's most urgent task —
 * the earliest next-due across the schedule (an earlier overdue date ranks
 * before "today"), with same-date ties broken by stable type order so the
 * same state always sorts the same way. Returns null for an empty schedule.
 */
export function mostUrgentActivity(
  activities: ActivityState[],
): ActivityState | null {
  if (activities.length === 0) return null;
  return activities.reduce((best, candidate) => {
    const byDate = candidate.nextDueAt.localeCompare(best.nextDueAt);
    if (byDate < 0) return candidate;
    if (byDate === 0 && candidate.type.localeCompare(best.type) < 0) {
      return candidate;
    }
    return best;
  });
}

/**
 * Derives the initial care plan for a plant:
 * - watering is always present (FR-003);
 * - fertilizing/repotting appear when the baseline provides an interval;
 * - humidityCare occasionalMist/pebble_tray yields a fixed 7-day activity,
 *   "none" yields nothing — unless a manual adjustment names it (the
 *   adjustment is then honored even for otherwise-unlisted types).
 * Adjustments override the baseline interval per activity type.
 */
export function createCarePlan(
  baseline: SpeciesBaseline,
  adjustments: Adjustment[],
  addedAt: ISODate,
): ActivityState[] {
  const override = new Map<ActivityType, number>(
    adjustments.map((a) => [a.type, a.intervalDays]),
  );

  const baselineActivities: { type: ActivityType; intervalDays: number }[] = [
    { type: "watering", intervalDays: baseline.wateringIntervalDays },
  ];
  if (baseline.fertilizingIntervalDays !== undefined) {
    baselineActivities.push({
      type: "fertilizing",
      intervalDays: baseline.fertilizingIntervalDays,
    });
  }
  if (baseline.repottingIntervalDays !== undefined) {
    baselineActivities.push({
      type: "repotting",
      intervalDays: baseline.repottingIntervalDays,
    });
  }
  const humidity: HumidityCare = baseline.humidityCare ?? "none";
  if (humidity !== "none") {
    baselineActivities.push({ type: "humidity", intervalDays: HUMIDITY_INTERVAL_DAYS });
  }

  const result: ActivityState[] = [];
  const handled = new Set<ActivityType>();
  for (const { type, intervalDays } of baselineActivities) {
    const effective = override.get(type) ?? intervalDays;
    if (effective >= 1) {
      result.push(newActivityState(type, effective, addedAt));
    }
    handled.add(type);
  }
  // Manual adjustments for otherwise-unlisted activity types are honored.
  for (const [type, intervalDays] of override) {
    if (!handled.has(type) && intervalDays >= 1) {
      result.push(newActivityState(type, intervalDays, addedAt));
    }
  }
  return result;
}

/** Completing re-anchors the schedule on the *actual* completion date
 *  (FR-006, early-completion edge case). Purity: the module never reads the
 *  wall clock; callers validate completedAt ≤ today and create the history
 *  entry (CareLogEntry) in the same transaction. */
export function completeActivity(
  state: ActivityState,
  completedAt: ISODate,
): ActivityState {
  return {
    ...state,
    lastCompletedAt: completedAt,
    nextDueAt: nextDueAt(completedAt, state.intervalDays),
  };
}

/**
 * Undo of the latest completion (007 UX-07): the state becomes "as if the
 * completion never happened" — anchored on the previous same-type completion
 * (`previousLastCompletedAt`, else the plant's start date) and the future is
 * recomputed from the CURRENT interval (surviving an interval adjustment
 * between completion and undo). Purity: no I/O; the repository runs this
 * inside the same transaction that removes the undone log entry.
 */
export function undoCompleteActivity(
  state: ActivityState,
  previousLastCompletedAt: ISODate | null,
  addedAt: ISODate,
): ActivityState {
  const anchor = previousLastCompletedAt ?? addedAt;
  return {
    ...state,
    lastCompletedAt: previousLastCompletedAt,
    nextDueAt: nextDueAt(anchor, state.intervalDays),
  };
}

/**
 * Interval adjustments (FR-011) affect only future occurrences: the new
 * nextDue is recomputed from the same anchor, and history is untouched.
 * Shortening may make the next due past-dated — that is honest overdue.
 *
 * Contract refinement over contracts/domain-api.md §6: `addedAt` is passed
 * explicitly because the anchor rule needs it when no completion exists.
 */
export function adjustActivity(
  state: ActivityState,
  newIntervalDays: number,
  addedAt: ISODate,
): ActivityState {
  if (!Number.isInteger(newIntervalDays) || newIntervalDays < 1) {
    throw new Error(`newIntervalDays must be a positive integer, got ${newIntervalDays}`);
  }
  const anchor = anchorOf(state, addedAt);
  return {
    ...state,
    intervalDays: newIntervalDays,
    nextDueAt: nextDueAt(anchor, newIntervalDays),
  };
}

/** Today as a local ISO calendar date — the only wall-clock touchpoint. */
export function todayISO(): ISODate {
  return format(new Date(), "yyyy-MM-dd");
}

/** True only for a real calendar date in the canonical YYYY-MM-DD form.
 *  Used by entry editing (interval/next-due/last-completed/history dates) so
 *  impossible dates ("2026-02-30") are rejected rather than silently rolled. */
export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseISO(value);
  return !Number.isNaN(parsed.getTime()) && format(parsed, "yyyy-MM-dd") === value;
}

function newActivityState(
  type: ActivityType,
  intervalDays: number,
  addedAt: ISODate,
): ActivityState {
  return {
    type,
    intervalDays,
    lastCompletedAt: null,
    nextDueAt: nextDueAt(addedAt, intervalDays),
  };
}
