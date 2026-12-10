# Data Model: Plant Info Page Restyle

Feature: [plan.md](./plan.md) · [spec.md](./spec.md) · Date: 2026-12-10

## Summary

No persistent data shape changes in this feature. Storage keeps the existing Dexie
records exactly as they are (see `specs/002-mui-atomic-ui/data-model.md` and the
003 extensions); the only writes the restyled page performs are the completion
records existing flows already write. This document records the data the new UI
reads, the exact write-set it may perform, and the presentation mappings the
contracts realize.

## Entities read by the new UI (unchanged shapes)

### PlantRow

| Field | Used for |
|---|---|
| `id` | Route identity, completion target. |
| `displayName` | Leading-card heading (first choice when set). |
| `location` | Supporting identity line inside the leading card. |
| `speciesId` | Species lookup for the botanical name; `null` → generic-species note only. |
| `activities` | Schedule rows and the action rail (one row + one button each). |

### PlantActivityRow (embedded in `PlantRow.activities`)

| Field | Used for |
|---|---|
| `type` | Row label, per-type date color (mapping below), icon glyph, completion target. |
| `intervalDays` | Supporting text “Every N days” (kept — never removed by the restyle). |
| `nextDueAt` | The colored date value and the derived due state. |
| `lastCompletedAt` | Supporting text “Last completed …” (kept). |

Derived state: `dueState(activity, todayISO())` → `overdue | due_today | upcoming`;
rendered through the existing `StatusPill` vocabulary (`Overdue` / `Due today` /
`Upcoming`). This pill is the non-color due-state cue; the date color encodes
activity type only.

### SpeciesRow

| Field | Used for |
|---|---|
| `commonName` | Heading fallback when `displayName` is unset (existing `plantTitle`). |
| `botanicalName` | Scientific name as secondary header text. |

Unlinked species (`speciesId === null`, or catalog row missing) → no scientific line
is rendered; the page otherwise behaves as today, including the generic-species
conservative-plan note.

### CareLogRow

Appended by the completion transaction (`id`, `plantId`, `type`, `completedAt`,
optional `note`). The history section reads it unchanged; per the follow-up
request it may also replace one entry (date/note) or delete one, through the
repository contract. Row shape is unchanged.

## Presentation mapping (design-owned, from `contracts/design-layer.md`)

| Activity type | Date color role | Icon glyph |
|---|---|---|
| `watering` | `info` | droplet |
| `fertilizing` | `warning` | granules |
| `humidity` | `primary` | mist |
| `repotting` | `text-secondary` | pot |

Invariants: the mapping is a pure function owned by the design layer; both color
schemes resolve the roles through the existing schemes (`info`/`warning`/`primary`
palette entries and `text.secondary`); no palette entry is added or changed; labels
are always plain visible text (color is never the sole carrier of type).

## State transitions performed by the new UI

**Complete activity** (from the leading card's action rail, per activity):
1. User taps a circular action button.
2. Repository call `completeCareActivity({ plant, type, completedAt: todayISO() })`.
3. One transaction: `plants.activities[type]` → `nextDueAt` recomputed and
   `lastCompletedAt` set from the completion date; one `careLog` row appended.
4. Live query re-renders the card: that activity's date moves, every other
   activity's dates and all intervals are unchanged, a new history entry appears.

Failure: the transaction's atomicity preserves the pre-tap state; the card shows a
specific, user-comprehensible message; retry is a fresh tap. This is the same
transition the Overview screen performs — identical outcome is guaranteed by
reusing the identical function, not by reimplementing it.

**Correct a watering/fertilizing entry** (follow-up, FR-012):
1. The user opens the row's inline editor and changes interval, next due date,
   and/or last completed date (blank = never).
2. Validation rejects non-integer intervals outside 1–365 and non-real
   `YYYY-MM-DD` dates before any write.
3. `plantsRepository.update(plantId, { activities })` replaces the whole activity
   list with that one entry changed; every other activity is byte-identical.
4. Failure keeps the form values and shows a specific message; nothing is written.

**Correct or remove a history entry** (follow-up, FR-012):
1. Edit: `careLogRepository.update(row)` replaces exactly one care-log row
   (completion date and optional note; blank note removes it). Delete:
   `careLogRepository.delete(id)` removes exactly one row, behind a confirmation.
2. These corrections do not retroactively change the plant schedule (interval /
   dates are corrected separately on the card). Row shape and storage schema are
   unchanged.

## Explicitly unchanged

- No table, index, schema version, or default changes; no migration.
- No export/backup v2 change (completion writes only records existing flows write;
  history corrections rewrite existing care-log rows only).
- No enrichment cache/settings change; the leading card never reads provider data.
- Schedule rules (`completeActivity`, `adjustActivity`, `dueState`, `todayISO`)
  are consumed as-is; editing writes explicit values and adds no recurrence rule.
- `isValidISODate` is a pure validation helper; no scheduling semantics change.
