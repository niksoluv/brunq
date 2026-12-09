# Data Model: Smart Plant Care MVP

**Feature**: `001-plant-care-app` | **Date**: 2026-12-08
Semantics for pure domain logic live in [contracts/domain-api.md](contracts/domain-api.md);
physical mapping lives in [contracts/storage-schema.md](contracts/storage-schema.md).

## Entities

### Species *(bundled seed catalog — read-only at runtime)*

| Field | Type | Rules |
|-------|------|-------|
| `id` | string (kebab-case slug) | unique, stable, e.g. `monstera-deliciosa`; import key |
| `commonName` | string | non-empty, e.g. "Monstera" |
| `botanicalName` | string | non-empty, e.g. "Monstera deliciosa" |
| `family` | string? | optional grouping label ("Araceae") |
| `careBaseline` | object | watering interval **required**; others optional (see below) |
| `sourceNote` | string | attribution for the baseline (shown in UI) |

`careBaseline`: `wateringIntervalDays` (int 1–120, required); optional
`fertilizingIntervalDays` (int 7–365), `repottingIntervalDays` (int 180–730),
`humidityCare` (`"none" | "occasionalMist" | "pebble_tray"`), `lightLevel`
(`"low" | "medium" | "bright" | "brightDirect"`), `lightNote` (string),
`temperatureMinC`/`temperatureMaxC` (int), `waterNote` (string). No dormancy
data in v1 (spec Clarifications Q1: constant intervals).

### Plant *(user-owned record)*

| Field | Type | Rules |
|-------|------|-------|
| `id` | uuid v4 string | unique, immutable |
| `speciesId` | string \| null | `null` = species unknown → generic plan, labeled as such everywhere shown (spec edge case) |
| `displayName` | string? | ≤ 60 chars; fallback: species commonName → "Unnamed plant" |
| `location` | string? | ≤ 60 chars free text ("living room") |
| `addedAt` | ISO date `YYYY-MM-DD` | defaults to creation date |
| `activities` | `PlantActivityState[]` | the effective care plan; one row per activity type; see below |

`PlantActivityState` (mutable plan state, stored on the plant):
`type` (`"watering" | "fertilizing" | "repotting" | "humidity"`),
`intervalDays` (effective interval = manual adjustment if set, else species
baseline), `lastCompletedAt` (ISO date \| null), `nextDueAt` (ISO date).
Manual adjustments (FR-011) mutate `intervalDays` on the matching activity —
no separate adjustments table exists, since the effective interval *is* the
adjustment.

### CareLogEntry *(completed care, immutable)*

| Field | Type | Rules |
|-------|------|-------|
| `id` | uuid v4 string | unique |
| `plantId` | uuid | FK → Plant; cascade-deleted with it (FR-015) |
| `type` | `"watering" \| "fertilizing" \| "repotting" \| "humidity"` | matches an activity |
| `completedAt` | ISO date | ≤ today at creation |
| `note` | string? | ≤ 500 chars |

Immutable once recorded (spec: history is never rewritten; FR-011). Deleting
a plant deletes its log (FR-015, confirmed).

### CareInfoCache *(Care Information Source)*

| Field | Type | Rules |
|-------|------|-------|
| `id` | `` `${speciesId}::${sourceId}` `` | unique per source |
| `speciesId` | slug string | index |
| `sourceId` | `"bundled" \| "perenual" \| "openfarm"` | which adapter produced it |
| `sourceName` / `sourceUrl` | string | visible attribution (FR-009) |
| `fetchedAt` | ISO datetime | staleness display (FR-010) |
| `payload` | object | optional `watering`/`light`/`temperature` strings + `tips: string[]` |

No TTL — cache is a convenience layer; UI always shows `fetchedAt`.

### Settings *(single document, device-local)*

| Field | Type | Rules |
|-------|------|-------|
| `notificationsEnabled` | boolean | default `false`; opt-in only (FR-016) |
| `enrichmentApiKey` | string? | device-local secret; **never exported** (Quality Standards) |

Webhook/Power-Automate fields deliberately absent in v1 (research §R6).

## Relationships

- Plant N:1 Species (by slug; broken link tolerated → species-less generic plan)
- Plant 1:N CareLogEntry (cascade delete)
- Plant 1:N PlantActivityState (embedded, owned)
- CareInfoCache N:1 Species (by slug)

## Derived, not stored: no task records

The "care task" of the spec is **a projection**, computed per render:
each plant activity yields `dueState = overdue | due_today | upcoming` by
comparing `nextDueAt` to today at date granularity. The Overview screen and
notification sweep are both read-only projections of this — no task table,
no lifecycle, nothing to garbage-collect. This is the v1 simplification of
FR-005/FR-006/FR-007; a future multi-occurrence backlog model (if ever
needed) can be added without schema damage by reusing `CareLogEntry`.

## State transitions

- **Plant**: created (with derived plan) → active (completions + interval
  adjustments) → removed by explicit confirmed delete (hard delete).
- **Activity state**: `nextDueAt = (lastCompletedAt ?? addedAt) +
  intervalDays` (calendar days, local dates — full rule in
  `contracts/domain-api.md`). Completion re-anchors; interval adjustment
  recomputes `nextDueAt` from the same anchor and touches nothing else.

## Uniqueness & identity

- Plant duplicate entries of one species are legal (spec edge case) and are
  distinguished only by `displayName`/`location` in the UI — no merging.
- Species slugs are the import/export join key; renaming a slug is a catalog
  migration, not a delete.

## Data volume

50 seed species; realistic single-user bounds: ≤ ~200 plants, ≤ ~520 log
entries per plant per year → tens of thousands of small records over years.
Every bound is orders of magnitude inside IndexedDB capacity; no pagination
is designed for v1 (lists capped in UI, not storage).
