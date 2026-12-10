---

description: "Task list for 004-plant-info-restyle"
---

# Tasks: Plant Info Page Restyle

**Input**: Design documents from `/specs/004-plant-info-restyle/`

**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md,
contracts/design-layer.md, contracts/plant-detail-ui.md, quickstart.md

**Tests**: REQUIRED — the constitution (Test-First, NON-NEGOTIABLE) mandates failing
tests before every implementation task. All implementation tasks below are preceded
by test tasks that must be observed failing.

**Organization**: Tasks are grouped by user story so each story is a complete,
independently testable increment: US1 (schedule card) → US2 (action rail on that
card) → US3 (page-wide coherence + both schemes).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Single project (per plan.md): `src/` and `tests/` at repository root.

<!-- ===================================================================== -->

## Phase 1: Setup

**Purpose**: Confirm the starting state before any feature work.

- [X] T001 Verify a green baseline before touching any file: run `npm test`,
      `npm run typecheck`, `npm run lint`, `npm run build` on the current working
      tree (which carries feature 003's uncommitted follow-up work that MUST be
      preserved). Record the results. If anything is red, stop and resolve with the
      user before T002 — feature 004 tasks assume the baseline passes. No file
      changes in this task.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: None required for this feature — the design atoms, repositories,
domain rules, and test infrastructure this restyle builds on all exist (see
plan.md §Project Structure). No tasks; user stories start directly after Phase 1.

**Checkpoint**: Baseline green; no foundational work outstanding.

---

## Phase 3: User Story 1 — Glanceable color-coded schedule card (Priority: P1) 🎯 MVP

**Goal**: The plant detail page opens with one leading card: plant name heading
with scientific name as secondary text, one schedule row per tracked activity
(status pill + label + kept interval/last-completed text + next-due date colored
by activity type), per data-model.md §Presentation mapping.

**Independent Test**: Open a plant with tracked activities: header shows name +
botanical secondary text (or no scientific line for unknown species); each activity
shows label + due-state pill + next date whose color follows the type mapping;
overdue rows carry the pill (non-color cue). Fully verifiable by viewing the page
and by the component tests.

### Tests for User Story 1 (write FIRST, observe failing)

- [X] T002 [P] [US1] Failing atom test for the `Typography` color extension:
      extend tests/design/Typography.test.tsx so `color` accepts
      `"primary" | "warning" | "info" | "text-secondary"` per
      contracts/design-layer.md §3 — each role renders (e.g. via the MUI color
      class on the typography element), the prop is absent-by-default behavior is
      byte-identical to today's rendering, and existing variant assertions stay
      green. Observe failing.
- [X] T003 [P] [US1] Failing unit test for the type→color mapping: new
      tests/design/activityColor.test.ts covering `ACTIVITY_DATE_COLOR`: watering
      → `info`, fertilizing → `warning`, humidity → `primary`, repotting →
      `text-secondary`, keys covering exactly the four `ActivityType` values
      (data-model.md §Presentation mapping; contracts/design-layer.md §4).
      Observe failing.
- [X] T004 [P] [US1] Failing component tests for the leading card: new
      tests/component/schedule-card.test.tsx (fixtures in the house style of
      tests/component/plan-section.test.tsx, real repositories over
      fake-indexeddb) covering: identity header variants — display name +
      botanical secondary when species row exists; display name only with no
      scientific line for unknown species (generic note still present, per
      spec FR-001); "Unnamed plant" fallback; location as muted supporting line;
      one row per activity in array order with due-state pill (`data-status`),
      `ACTIVITY_LABEL` text, kept "Every N days"/"Last completed" supporting text
      (spec FR-002/FR-004, contracts/plant-detail-ui.md §2), and a colored
      next-due date carrying `data-activity={type}` with the mapped color role.
      Observe failing.

### Implementation for User Story 1

- [X] T005 [US1] Extend the `Typography` atom with the optional `color` prop in
      src/design/atoms/Typography.tsx (contracts/design-layer.md §3): only
      existing scheme tokens, no new values, default rendering unchanged. Makes
      T002 pass.
- [X] T006 [P] [US1] Add src/design/activityColor.ts with `ACTIVITY_DATE_COLOR`
      (contracts/design-layer.md §4) and export it via src/design/index.ts along
      with the widened Typography prop type. Unknown future types fail
      typecheck (no silent default). Makes T003 pass.
- [X] T007 [US1] Implement src/components/plant-detail/ScheduleCard.tsx
      (replaces the read-only plan view per research.md R1): identity header +
      schedule rows exactly per contracts/plant-detail-ui.md §2 — `plantTitle`
      fallbacks, botanical secondary only when a species row exists, location
      line, generic-species conservative-plan note, rows composed of StatusPill +
      label + supporting text + `Typography` date colored by
      `ACTIVITY_DATE_COLOR[type]` with `data-activity`. Presentation only: no
      completion writes, no repository calls. Makes T004 pass.
- [X] T008 [US1] Swap the page composition in
      src/components/plant-detail/PlantDetailScreen.tsx: render `ScheduleCard`
      as the leading element and remove the screen's own `screenTitle`/location
      lines (rendered once, in the card); keep the relative order of
      EditDeleteSection → InfoSection → AdjustPlanControl → HistorySection
      (contracts/plant-detail-ui.md §1). Delete
      src/components/plant-detail/PlanSection.tsx and grep for stale imports;
      update tests/component/plan-section.test.tsx by removing the obsolete
      PlanSection describes while keeping its 003 AdjustPlanControl describes
      untouched.
- [X] T009 [US1] Verify US1 end-to-end: full `npm test` + `npm run typecheck`
      green; manual quickstart.md steps 1–3 (leading card, schedule colors,
      identity variants). **Checkpoint**: MVP — the redesigned card is usable and
      independently validated; stop-and-demo if desired.

---

## Phase 4: User Story 2 — One-tap circular activity completion (Priority: P2)

**Goal**: From the leading card's edge, one circular icon button per activity
completes that activity through `completeCareActivity` — same outcome as the
Overview flow: date advances, history entry appears, other activities untouched;
failure shows a specific message and keeps the pre-tap schedule; busy taps are
no-ops.

**Independent Test**: On a plant with ≥2 activities, tap one action button: that
activity's date advances, others don't, history gains today's entry. Rejected
repository write shows a visible message with dates intact and retry enabled.

### Tests for User Story 2 (write FIRST, observe failing)

- [X] T010 [P] [US2] Failing atom tests for the new circular-action elements: new
      tests/design/ActivityAction.test.tsx covering `ActivityIcon` (one distinct
      glyph per type via inline SVG/SvgIcon with `currentColor`, `aria-hidden`,
      `data-activity={type}`) and `ActivityAction` (circular icon button with the
      caller-provided `aria-label` string verbatim, `disabled` honored, `busy`
      renders `data-busy="true"` and disables, contains the icon for its type) —
      per contracts/design-layer.md §1–§2, imported from
      `../../src/design`. Observe failing.
- [X] T011 [US2] Failing rail-behavior tests appended to
      tests/component/schedule-card.test.tsx: one accessible action per activity
      ordered with the rows, name exactly
      `` `Complete ${ACTIVITY_LABEL[type]} for ${plantTitle(plant, species)}` ``;
      tapping one button records completion for today via the real repository —
      that activity's `nextDueAt`/`lastCompletedAt` advance, every other activity
      and all intervals are byte-identical (data-model.md §State transitions
      performed by the new UI; contracts/plant-detail-ui.md §2 Action rail), one
      history row appears; per-activity busy disables only that button during
      flight; a rejected write leaves the pre-tap schedule, renders a specific
      user-comprehensible message (no raw error text), and re-enables retry;
      success clears the message. Observe failing.

### Implementation for User Story 2

- [X] T012 [P] [US2] Implement `ActivityIcon` in
      src/design/atoms/ActivityIcon.tsx and export it from src/design/index.ts:
      one hand-rolled inline-SVG glyph per type (watering droplet, fertilizing
      granules, repotting pot, humidity mist) inside MUI `SvgIcon`, 24×24,
      `currentColor`, `aria-hidden`, `data-activity` (research.md R2; zero new
      dependencies). Makes the icon part of T010 pass.
- [X] T013 [US2] Implement `ActivityAction` in
      src/design/atoms/ActivityAction.tsx (wraps `ActivityIcon` from T012) over
      MUI `IconButton` round shape and export it from src/design/index.ts:
      presentational only — no completion logic, no repository access
      (contracts/design-layer.md §2). Makes T010 pass fully.
- [X] T014 [US2] Wire the action rail into
      src/components/plant-detail/ScheduleCard.tsx: one `ActivityAction` per
      activity ordered with the rows, accessible names built from shared labels
      (`Complete ${ACTIVITY_LABEL[type]} for ${plantTitle(...)}`), onClick
      calling `completeCareActivity({ plant, type, completedAt: todayISO() })`
      through the repository contract (never direct Dexie writes), per-activity
      busy state disabling only the tapped button, failure → specific `Banner`
      message adjacent to the rail with pre-tap state preserved and retry
      possible, success → clear any failure message. Makes T011 pass.
- [X] T015 [US2] Verify US2 end-to-end: full `npm test` green; manual
      quickstart.md steps 4–5 (one-tap completion journey, failure path note).
      **Checkpoint**: Stories 1+2 both work independently.

---

## Phase 5: User Story 3 — Coherent page, both color schemes (Priority: P3)

**Goal**: The remaining sections share the leading card's card/typography
language with zero behavior change; everything is legible in light and dark
schemes using existing tokens; all pre-existing flows pass their acceptance
behavior unchanged.

**Independent Test**: Walk the page section by section in both schemes and in
every pre-existing flow (edit, delete, adjust plan, care-info states, history);
consistent treatment, no behavior drift.

### Tests for User Story 3 (write FIRST, observe failing)

- [X] T016 [P] [US3] Failing page-composition and scheme tests: new
      tests/component/plant-detail-screen.test.tsx covering
      contracts/plant-detail-ui.md §1: leading ScheduleCard renders before the
      other sections (section order asserted via aria-labels: Care information,
      Adjust plan, Care history, plus the edit/delete affordances present), the
      page title appears exactly once (inside the card), and the full page
      renders without crashing under both color schemes following the existing
      DesignProvider test pattern in tests/design/DesignProvider.test.tsx
      (light + dark; scheme-forced renders of the whole screen). Observe
      failing.
- [X] T017 [P] [US3] Failing regression guards for the FR-009 flows:
      extend tests/component/plant-detail-screen.test.tsx with journey-level
      assertions that the untouched behaviors still respond on the restyled page
      — edit form opens/saves, delete opens ConfirmDialog, adjust-plan interval
      validation rejects 0/366, history stays insert-only with no edit
      affordances (amended by the Phase 7 follow-up — T026 updates these guards
      to the requested edit/delete corrections) (contracts/plant-detail-ui.md §3).
      Observe failing.

### Implementation for User Story 3

- [X] T018 [US3] Apply the shared card/typography treatment across the remaining
      plant-detail sections — src/components/plant-detail/EditDeleteSection.tsx,
      src/components/plant-detail/InfoSection.tsx,
      src/components/plant-detail/AdjustPlanControl.tsx,
      src/components/plant-detail/HistorySection.tsx — treatment-only per
      contracts/plant-detail-ui.md §3: same `Card`/`Typography`/`Banner`/`StatusPill`
      language as the leading card; every enrichment state (off, no match, needs
      selection, cached + refresh, refresh failure, cadence suggestion, offline)
      stays distinct and visible; no behavior, state, message, or persistence
      changes. Makes T016 and T017 pass.
- [X] T019 [US3] Verify US3: run the full FR-009 regression set —
      tests/component/plant-detail-admin.test.tsx,
      tests/component/plant-detail-info.test.tsx,
      tests/component/plan-section.test.tsx (AdjustPlanControl describes),
      tests/component/add-plant.test.tsx, tests/component/settings-enrichment.test.tsx
      — all green without behavior-driven changes; manual quickstart.md steps 6–8
      (both schemes, regression walk, offline). **Checkpoint**: all stories
      independently functional.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Final validation and documentation.

- [X] T020 Run the full quickstart.md journey once (all steps, both schemes) and
      confirm its exit criteria; fix any finding with a failing test first
      (constitution II) before code changes.
- [X] T021 [P] Update README.md if it describes the plant detail page sections or
      screenshots so documentation matches the restyled page (docs only, no code).
- [X] T022 Final release gates: `npm test`, `npm run typecheck`, `npm run lint`,
      `npm run build` all green; the pre-existing build chunk-size warning stays
      recorded (plan.md §Testing); confirm no leftover references to
      PlanSection (`grep -r "PlanSection" src tests`), no unused exports, and
      user-facing text still fully English.

---

## Phase 7: Follow-up — editable watering/fertilizing entries (user request)

**Purpose**: The user requested correcting schedule entries and history records
directly on the plant page. This intentionally supersedes the earlier
insert-only history UI affordance (row shape and storage are unchanged).

- [X] T023 [P] Add the `isValidISODate` domain validation rule with unit tests
      (real `YYYY-MM-DD` calendar dates only).
- [X] T024 [US2] Failing tests then inline editing on ScheduleCard: Edit control
      only on watering/fertilizing rows; interval (1–365), next due date, and
      last completed date (blank = null) saved through the repository; every
      other activity untouched; invalid values disable Save; cancel writes
      nothing; a failed save shows a specific message and keeps the form.
- [X] T025 [US3] Failing tests then HistorySection corrections: per-entry Edit
      (completion date + note) and Delete behind a confirmation, through new
      `careLogRepository.update/delete`; date validation and visible failures.
- [X] T026 Update the two insert-only history regression guards
      (plant-detail-admin, plant-detail-screen) to the requested correction
      affordances and tighten the loose `/Edit/i` selector.
- [X] T027 Amend spec FR-012, contracts/plant-detail-ui.md, and data-model.md to
      record the user-directed rule change.
- [X] T028 Final gates: full `npm test`, typecheck, lint, build, plus a browser
      pass over the new editing flows.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 blocks everything — feature work starts only from a
  green baseline over the preserved 003 working tree.
- **Foundational (Phase 2)**: explicitly empty; no blocking prerequisites.
- **US1 (Phase 3)**: after T001. US2 (Phase 4) builds on the ScheduleCard from
  US1 (T007) — the rail lives on that card. US3 (Phase 5) needs the completed
  page from US1+US2.
- **Polish (Phase 6)**: after all user stories.

### User Story Dependencies

- **US1 (P1)**: independent of other stories; starts after T001.
- **US2 (P2)**: depends on US1's ScheduleCard (T007/T008) — its tests (T011)
  extend the schedule-card test file; cannot start before T008.
- **US3 (P3)**: depends on US1+US2 (page coherence includes the rail and the
  leading card); cannot start before T014.

### Within Each User Story

- Tests are written and observed FAILING before their implementation task
  (constitution II; checklists above note which task each test task unblocks).
- Design atoms and mapping before the card/rail wiring that consumes them.
- Each story's verify task closes the story before the next priority starts.

### Parallel Opportunities

- **US1**: T002 / T003 / T004 are independent test files/states → parallel;
  T006 is parallel with T005 once their tests fail.
- **US2**: T010 and T011 are parallel test surfaces; T012 is parallel with the
  rail tests since it touches only design files.
- **US3**: T016 and T017 are parallel test additions; T018 implements both.
- **Polish**: T021 is parallel with T020/T022 (docs vs. verification).
- Stories themselves are sequential (US2/US3 build on the card), but within-story
  test/atom work overlaps as marked.

---

## Parallel Example: User Story 1

```bash
# Write all failing US1 tests together (three independent files):
Task: "T002 Typography color-role atom test in tests/design/Typography.test.tsx"
Task: "T003 color mapping unit test in tests/design/activityColor.test.ts"
Task: "T004 leading-card component tests in tests/component/schedule-card.test.tsx"

# Then the two independent design-layer implementations:
Task: "T005 Typography color prop in src/design/atoms/Typography.tsx"
Task: "T006 ACTIVITY_DATE_COLOR in src/design/activityColor.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. T001 baseline → 2. T002–T004 failing tests → 3. T005–T007 design layer +
   ScheduleCard → 4. T008 page composition → 5. T009 checkpoint.
   **STOP and VALIDATE**: the page already looks like the reference (minus rail).

### Incremental Delivery

1. US1 → visible redesign (MVP). 2. US2 → one-tap completion from the card.
3. US3 → coherence + scheme hardening + FR-009 regression guards.
4. Polish → quickstart validation, docs, final gates.

### Single-Developer Flow (expected for this repo)

Run strictly top-to-bottom in task-ID order; the [P] markers are
opportunities, not requirements. Commit after each logical group (003's history
follows the same pattern).

---

## Notes

- [P] tasks = different files, no dependencies.
- [Story] label maps task to specific user story for traceability.
- Verify tests fail before implementing; never mark a task complete with failing
  tests (constitution quality gate).
- Every implementation task's contract citations point at
  contracts/design-layer.md, contracts/plant-detail-ui.md, and data-model.md §§;
  follow those instead of restating constraints.
- The working tree's uncommitted 003 follow-up changes must remain intact
  throughout (plan.md §Constraints).
