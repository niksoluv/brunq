/** Pure domain types for brunq plant care (contracts/domain-api.md). */

export type ActivityType = "watering" | "fertilizing" | "repotting" | "humidity";

export type DueState = "overdue" | "due_today" | "upcoming";

/** ISO calendar date "YYYY-MM-DD" in local time — never a timestamp. */
export type ISODate = string;

export type HumidityCare = "none" | "occasionalMist" | "pebble_tray";

/** Scheduling-relevant subset of the species care baseline
 *  (data-model.md → Species.careBaseline). Display fields beyond these live
 *  in the catalog row itself, not in the scheduling rules. */
export interface SpeciesBaseline {
  speciesId: string;
  /** int 1–120 (data-model.md → Species.careBaseline.wateringIntervalDays) */
  wateringIntervalDays: number;
  /** int 7–365 */
  fertilizingIntervalDays?: number;
  /** int 180–730 */
  repottingIntervalDays?: number;
  humidityCare?: HumidityCare;
}

/** One recurring care activity: effective interval is a manual adjustment
 *  when set, else the species baseline. */
export interface ActivityState {
  type: ActivityType;
  intervalDays: number;
  lastCompletedAt: ISODate | null;
  nextDueAt: ISODate;
}

/** Per-plant manual interval adjustment (spec FR-011). */
export interface Adjustment {
  type: ActivityType;
  intervalDays: number;
}
