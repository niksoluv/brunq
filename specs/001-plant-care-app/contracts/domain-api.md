# Contract: Domain API (pure scheduling rules)

**Feature**: `001-plant-care-app` | **Status**: v1
Implemented in `src/domain/*`; **no I/O, no Dexie, no React** imports
allowed — this module is the TDD target (constitution principle II) and the
single source of scheduling truth.

```ts
export type ActivityType = "watering" | "fertilizing" | "repotting" | "humidity";
export type DueState = "overdue" | "due_today" | "upcoming";
export type ISODate = string; // "YYYY-MM-DD", local calendar dates only

export interface SpeciesBaseline {
  speciesId: string;
  wateringIntervalDays: number;               // required (1–120)
  fertilizingIntervalDays?: number;           // 7–365
  repottingIntervalDays?: number;             // 180–730
  humidityCare?: "none" | "occasionalMist" | "pebble_tray";
}

export interface Adjustment { type: ActivityType; intervalDays: number }
export interface ActivityState {
  type: ActivityType;
  intervalDays: number;        // effective (adjustment ? adjustment : baseline)
  lastCompletedAt: ISODate | null;
  nextDueAt: ISODate;
}
```

## Functions & invariants

1. `createCarePlan(baseline: SpeciesBaseline, adjustments: Adjustment[], addedAt: ISODate): ActivityState[]`
   - Always includes `watering` (FR-003); adds each optional activity for
     which the baseline (plus no adjustment) provides an interval; humidity
     maps `pebble_tray`/`occasionalMist` to a 7-day interval, `"none"` to no
     activity.
   - Effective `intervalDays` = matching adjustment's value if present, else
     baseline; adjustments for unlisted activity types are honored too.
   - `lastCompletedAt = null`, `nextDueAt = addedAt + intervalDays`.

2. `nextDueAt(anchor: ISODate, intervalDays: number): ISODate`
   - `anchor + intervalDays` **calendar days in local time**
     (date-fns `addDays`/`startOfDay`); never timestamps, never UTC
     conversion (research §R3).

3. `anchorOf(state, addedAt: ISODate): ISODate`
   - `lastCompletedAt ?? addedAt`. **The anchor is the only thing the
     schedule hangs off** — recurring rule of the whole app.

4. `dueState(state: ActivityState, today: ISODate): DueState`
   - `overdue` if `nextDueAt < today`; `due_today` if equal; `upcoming`
     beyond. Date-level comparison only (no "due in 3 hours").

5. `completeActivity(state: ActivityState, completedAt: ISODate): ActivityState`
   - Sets `lastCompletedAt = completedAt` (must be ≤ today), recomputes
     `nextDueAt` from the new anchor. Completing early is legal (spec edge
     case): the next due simply follows the actual completion. The caller
     persists the returned state AND appends the `CareLogEntry` — history
     entries are never derived post-hoc (FR-006/FR-012).

6. `adjustActivity(state: ActivityState, newIntervalDays: number): ActivityState`
   - New effective interval; `nextDueAt` recomputed from the **same anchor**
     (spec FR-011: future-only, history untouched). Shortening may make
     `nextDueAt` past-dated — that is honest overdue, not an error.

7. `searchSpecies(species: {id, commonName, botanicalName, aliases: string[]}[], q: string): Match[]`
   - Normalize: lowercase, strip diacritics, collapse whitespace. Match
     types ranked: (a) common name/alias **starts-with**, (b) botanical
     starts-with, (c) any substring; empty `q` = no results. Deterministic
     ordering, ties by alphabetical common name (FR-001).

## Testing contract

Every rule above has a failing-first Vitest unit test in `tests/unit/`
before its implementation (red-green-refactor). Boundary cases required:
interval 1 and 120 DST-boundary arithmetic, complete before/after anchor,
adjustment on unlisted type, `nextDueAt` = today (due_today, not overdue),
search with empty/unicode queries.
