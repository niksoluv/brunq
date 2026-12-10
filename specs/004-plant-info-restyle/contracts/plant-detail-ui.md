# Contract: Plant Detail Page Composition (004)

Feature: [plan.md](./plan.md) · Governs `src/components/plant-detail/**` for the
restyle. Behavior contracts of the untouched feature areas (003 enrichment states,
US4 edit/delete, US4 plan adjustments, history — including the follow-up
correction affordances of FR-012) are inherited
unchanged from `specs/003-perenual-enrichment/` and `specs/002-mui-atomic-ui/` and
from the corresponding component tests.

## 1. Page structure (`PlantDetailScreen.tsx`)

```text
1. ScheduleCard (LEADING — identity + schedule + action rail)
2. EditDeleteSection            (behavior unchanged)
3. InfoSection                  (bundled + Perenual states unchanged)
4. AdjustPlanControl            (behavior unchanged)
5. HistorySection               (behavior unchanged)
```

The screen stops rendering its own separate `screenTitle`/`Location` lines —
identity moves into the leading card (shown once, not twice). Relative order of
sections 2–5 is preserved from the existing screen.

## 2. `ScheduleCard.tsx` (replaces `PlanSection.tsx`)

```ts
function ScheduleCard(props: { plant: PlantRow; species?: SpeciesRow | null })
```

### Header

- Heading: `plantTitle(plant, species)` (display name → species common name →
  "Unnamed plant").
- Secondary line: `species.botanicalName` in muted secondary text when a species
  row exists; rendered ONLY then — no placeholder line for unknown species. The
  existing generic-species conservative-plan note remains for generic-planned
  plants.
- `plant.location`, when set, appears as a muted supporting identity line in the
  header area.

### Schedule rows (one per entry in `plant.activities`, existing array order)

Each row shows, in this composition:

1. `StatusPill` with the row's due state label (Overdue / Due today / Upcoming) —
   the non-color due-state cue.
2. Activity label as visible text (shared `ACTIVITY_LABEL` vocabulary).
3. Supporting text kept from the current plan view: “Every N days” interval and
   “Last completed …” when present — the restyle must not drop existing
   information.
4. Next-due date value rendered via `Typography` with
   `ACTIVITY_DATE_COLOR[activity.type]` and `data-activity={type}` (test hook).

### Action rail

- One `ActivityAction` per activity, ordered to match the rows.
- Accessible name: `` `Complete ${ACTIVITY_LABEL[type]} for ${plantTitle(plant, species)}` ``
  (the same vocabulary the Overview screen uses).
- `onClick` wires `completeCareActivity({ plant, type, completedAt: todayISO() })`
  through the repository contract. The component MUST NOT write to Dexie directly.
- Per-activity busy state: while that activity's completion is in flight its
  button is disabled/busy; other buttons stay enabled; a second tap on the same
  button is a no-op.
- Failure: a specific, user-comprehensible message renders in a `Banner` adjacent
  to the rail (never raw error text/stacks, never silent); the pre-tap schedule
  remains (transaction atomicity); the button returns to enabled so the user can
  retry. Success clears any failure message.

### Inline entry editing (follow-up, FR-012)

- Watering and fertilizing rows expose an `Edit` control whose accessible name
  is `Edit <activity label> for <plantTitle>`. Opening it shows that entry's
  interval (whole days 1–365), next due date, and last completed date
  (blank = never), with Save/Cancel.
- Saving writes the corrected activity list through `plantsRepository.update`
  (never Dexie directly), leaves every other activity untouched, and closes the
  form. Invalid intervals or non-real `YYYY-MM-DD` dates disable Save; a failed
  save shows a specific message and keeps the form values for retry.
- Repotting/humidity stay read-only on this card; their intervals remain
  adjustable under "Adjust plan".

## 3. Sections 2–5: treatment-only changes

- Same card/typography language as the leading card (`Card`, `Typography`,
  `Banner`, `StatusPill`, `Button` via `src/design`); no behavior, state, message,
  validation, or persistence changes.
- `InfoSection` keeps every enrichment state distinct and visible — including not
  enabled, no match, needs selection with `SpeciesMatchPicker`, cached snapshot
  with attribution + refresh, refresh failure + retry, the guide-cadence
  suggestion card, and offline banners. Restyling must not merge or hide states.
- `HistorySection` appends new completions and, per the follow-up request,
  exposes explicit per-entry corrections: edit the completion date/note or
  delete the entry behind a confirmation. New entries still arrive only from
  completion flows, and the stored row shape is unchanged.
- `EditDeleteSection` keeps the confirmation dialog before delete and navigates
  to `/plants` after success.
- `AdjustPlanControl` keeps interval validation (1–365), the manual missing-
  activity addition anchored at today, and its sanitized failure message.

## 4. Regression guarantee

The pre-existing acceptance flows listed in spec.md (FR-009/SC-004) — edit, delete
with confirmation, plan adjustment, manual activity addition, care-information
states, history — must pass their existing component tests after the restyle. Any
test change must be markup-driven (selectors/markup legitimately changed), never
behavior-driven. The one intentional behavior addition is the follow-up entry
correction (FR-012); the two insert-only history guards were updated for it.

## 5. Test hooks (stable, for the component tests)

| Hook | Where | Purpose |
|---|---|---|
| `data-activity={type}` | date value; action button; icon | Per-type color mapping + rail/row correspondence |
| `data-busy="true"` | completing action button | In-flight state |
| `data-status={state}` | StatusPill label (existing) | Due-state emphasis assertions |
| `data-variant={variant}` | Typography (existing) | Identity/heading variant assertions |
