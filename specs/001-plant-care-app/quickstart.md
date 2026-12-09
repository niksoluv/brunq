# Quickstart: run & validate

**Feature**: `001-plant-care-app` | **Date**: 2026-12-08
Reads: [plan.md](plan.md) · [data-model.md](data-model.md) ·
[contracts/](contracts/domain-api.md) · [../spec.md](spec.md)

## Prerequisites

- Node.js ≥ 20 LTS, npm ≥ 10
- A current-generation desktop or mobile browser (Chrome, Edge, Firefox,
  Safari), plus DevTools access for the offline scenario

## Setup & run

```bash
npm install          # first run installs all toolchain deps
npm run dev          # dev server → http://localhost:5173
```

First launch seeds the 50-species bundled catalog automatically (storage
contract §Seeding). No backend, keys, or accounts are involved.

```bash
npm test            # Vitest: unit (domain) + contract + component suites
npm run build       # production bundle → dist/
npm run preview     # serve the built bundle locally
```

## Validation scenarios

Each maps to a spec user story. Anything below that fails = bug.

### 1. Add plant → care plan (US1 / FR-001..004)

1. Open app → **Add plant** → search "monstera".
2. Expect: suggestions appear while typing (common + botanical match).
3. Choose a species, optionally type a nickname + location → **Save**.
4. Expect: plan visible immediately, **watering** with a next-due date,
   ≤ 5 s after saving (SC-002).
5. Add a second monstera under a different nickname → expect two
   independently tracked collections (FR-001 scenario 3).

### 2. Overview & completion (US2 / FR-005..007)

1. Open the overview → expect due/overdue items grouped with dates, and the
   rest under "upcoming", across **all** plants.
2. Mark one activity done → expect a history entry on the plant page and
   its next due = completion date + interval (domain contract §5).
3. Fast-forward test (adjust a plant's interval to 1 day, complete, then
   check the next day): overdue items render visually distinct and remain
   visible — nothing auto-completes or hides (FR-007).

### 3. Tips, offline & attribution (US3 / FR-008..010)

1. Open a plant detail → expect species info (watering, light, temperature
   at minimum) and tips with **source name + URL + fetched date** visible.
2. DevTools → Network → **Offline**, reload: the plant list, plan, and due
   tasks still work (SC-007); the plant page shows **cached** info marked
   with its last-fetch date; a visible banner states refresh failed —
   nothing is silently stale (FR-010).

### 4. Adjust & history (US4 / FR-011..012)

1. Change a plant's watering interval → future due moves (recomputed from
   the anchor — domain contract §6); that plant's history is unchanged.
2. Open the plant's history → every completed activity with type, date,
   optional note; entries immutable (no edit affordance).

### 5. Export / import (FR-013)

1. Settings → **Export** → a download; inspect it against
   [contracts/export-format.md](contracts/export-format.md) (format string,
   version 1, ISO dates; no API key inside).
2. Fresh browser profile → **Import** → two-step confirm → collection +
   history identical (SC-006); import of a malformed file shows a specific
   error naming the offending field and changes nothing.

### 6. Reminders (FR-016, optional permission path)

1. Enable reminders → browser permission prompt → grant.
2. Make an activity due (interval 1 day, past completion) → exactly one
   notification; while the activity stays overdue, **no repeats**.
3. Deny permission → app fully usable anyway (edge case §reminders).

## Definition of done for the demo

- All scenarios above pass; `npm test` green; no console errors anywhere;
  every empty state (no plants yet / no tips / no history) reads as a real
  sentence, not a blank area.
