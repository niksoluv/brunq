

---

description: "Task list for Smart Plant Care MVP"

---

# Tasks: Smart Plant Care MVP

**Input**: Design documents from `/specs/001-plant-care-app/`

**Prerequisites**: plan.md ✅ · spec.md ✅ · research.md ✅ · data-model.md ✅ · contracts/ ✅ · quickstart.md ✅

**Tests**: Tests are included and mandatory — the project constitution's
principle II (Test-First, NON-NEGOTIABLE) requires red-green-refactor for
the domain module and contract tests (plan.md §Testing). Write test tasks
first and ensure they FAIL before implementing the paired task.

**Organization**: Tasks are grouped by user story (spec.md priorities
US1=P1 … US4=P4) so each story is independently implementable and testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no unfinished dependencies)
- **[Story]**: the user story this task belongs to (US1–US4)
- Every description names exact file paths
- Constrained-field tasks cite `data-model.md` `Entity.field` per the data
  model's canonical rules

## Path Conventions

Single web project (plan.md §Project Structure): `src/` and `tests/` at the
repository root.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project scaffold, toolchain, seed data, and shared UI
primitives. No story work before this is green.

- [x] T001 Scaffold the project per plan.md §Project Structure: `package.json` (runtime deps exactly react, react-dom, dexie, dexie-react-hooks, date-fns), `vite.config.ts`, `tsconfig.json` (strict), `index.html`, `src/main.tsx`, placeholder `src/App.tsx`; verify `npm run dev` serves
- [x] T002 [P] Add styling + lint foundation: design tokens in `src/styles/tokens.css` (light/dark custom properties), base CSS; `eslint.config.js` with no-empty-catch and explicit-type-import rules; npm scripts `dev`/`build`/`test`/`lint`
- [x] T003 [P] Configure Vitest + @testing-library/react + jsdom in `vitest.config.ts` with `tests/unit`, `tests/contract`, `tests/component` projects and a passing smoke test (`tests/unit/smoke.test.ts`)
- [x] T004 [P] Configure PWA for offline shell (SC-007/NFR-001): `vite-plugin-pwa` in `vite.config.ts`, manifest (name, icons, standalone display), service-worker precache of the app bundle; verify via `npm run build && npm run preview` with DevTools offline
- [x] T005 [P] Author bundled seed catalog `src/data/seed/species.json`: 50 common houseplants with `id` slug, `commonName`, `botanicalName`, `aliases[]`, and `careBaseline` per `data-model.md` → `Species.id`, `Species.careBaseline.wateringIntervalDays` (int 1–120, required), `Species.careBaseline.fertilizingIntervalDays` (7–365), `Species.careBaseline.repottingIntervalDays` (180–730), `Species.careBaseline.humidityCare` / `Species.careBaseline.lightLevel` enums, plus `Species.sourceNote` attribution; no dormancy/seasonal data (spec Clarifications Q1)
- [x] T006 [P] Build shared UI primitives in `src/components/shared/`: `ErrorBoundary.tsx`, `Banner.tsx`, `ConfirmDialog.tsx`, `EmptyState.tsx` (constitution principle V: no silent failures; reused by delete/import/permission flows)

**Checkpoint**: scaffold + toolchain green; `npm run dev` and `npm test` both pass

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Pure domain module, storage layer, and app shell — everything
all four stories stand on. ⚠️ No user story work until this phase is done.

**⚠️ CRITICAL**: TDD order applies — write failing tests, run, then
implement.

- [x] T007 Write failing unit tests `tests/unit/schedule.test.ts` for the full scheduling contract `contracts/domain-api.md` §1–6 (`createCarePlan`, `nextDueAt`, `anchorOf`, `dueState`, `completeActivity`, `adjustActivity`): interval boundaries 1 and 120, `due_today` vs `overdue` at equality, early completion re-anchor, adjustment on unlisted activity type, calendar-day (DST-safe) arithmetic
- [x] T008 Implement `src/domain/types.ts` + `src/domain/schedule.ts` to make T007 green (pure functions, zero I/O — contracts/domain-api.md header rule)
- [x] T009 Write failing unit tests `tests/unit/search.test.ts` for `contracts/domain-api.md` §7 `searchSpecies`: common/alias starts-with > botanical starts-with > substring ranking, diacritic/unicode and empty queries (FR-001)
- [x] T010 Implement `src/domain/search.ts` to make T009 green
- [x] T011 Write failing contract tests `tests/contract/storage.test.ts` for the Dexie layer per `contracts/storage-schema.md` rules 1–5: first-run seeding loads the 50-species catalog idempotently, plant delete cascades `careLog` in one transaction (`data-model.md` → CareLogEntry cascade, FR-015), log rows insert-only/immutability (data-model.md → CareLogEntry immutability), lazy `settings` default creation
- [x] T012 Implement `src/data/db.ts` + `src/data/repositories.ts` (+ seed loader wiring) to make T011 green, exactly matching the store/index layout and typed repository surface in `contracts/storage-schema.md`
- [x] T013 Build the app shell in `src/App.tsx` + `src/components/shared/Layout.tsx`: hash routing (`#/overview`, `#/plant/:id`, `#/add`, `#/settings`), nav, `ErrorBoundary` integration, placeholder screens for each route

**Checkpoint**: Foundation ready — domain, storage, and shell are tested and
user stories can begin

---

## Phase 3: User Story 1 — Add a plant and get its care plan (Priority: P1) 🎯 MVP

**Goal**: The owner adds a plant by naming its species and the app decides
the care plan instantly (watering core).

**Independent Test**: Run the app, add one plant via species search, see its
per-plant schedule immediately — no other story needed (quickstart scenario
1).

### Tests for User Story 1 (write FIRST, verify RED)

- [x] T014 [P] [US1] Component tests `tests/component/add-plant.test.tsx`: suggestions while typing (FR-001), save creates plant with derived watering plan without manual schedule config (FR-003), nickname/location optional per `data-model.md` → `Plant.displayName` (≤60) / `Plant.location` (≤60), `null` species fallback labeled "Species unknown — generic plan" (data-model.md → Plant.speciesId)
- [x] T015 [P] [US1] Component tests `tests/component/plan-section.test.tsx`: plan card shows each activity with next-due dates, two same-species plants tracked independently (US1 acceptance 3–4)

### Implementation for User Story 1

- [x] T016 [US1] Implement species search + add form in `src/components/add-plant/` (`SpeciesSearch.tsx` typeahead over `domain.searchSpecies`, `AddPlantForm.tsx` with optional displayName/location fields, save via plants repository calling `domain.createCarePlan` with species baseline + no adjustments; `ConfirmDialog` for duplicate-species hint) to make T014 green
- [x] T017 [US1] Implement `src/components/plant-list/` (plant cards from `useLiveQuery`, species/generic-plan label, count) 
- [x] T018 [US1] Implement `src/components/plant-detail/PlanSection.tsx` (activities with dates via `domain.dueState`, visual due/overdue/upcoming markers) and wire save→detail navigation so quickstart scenario 1 passes (FR-004)

**Checkpoint**: US1 fully usable — a plant can be added and its plan seen

---

## Phase 4: User Story 2 — See and complete what the plants need today (Priority: P2)

**Goal**: One cross-plant overview of due-today/overdue/upcoming with
one-action completion and single-shot opt-in reminders.

**Independent Test**: Seed ≥2 plants (fixtures), view overview groups, mark
done, observe history + next-due recalculation (quickstart scenario 2).

### Tests for User Story 2 (write FIRST, verify RED)

- [x] T019 [P] [US2] Component tests `tests/component/overview.test.tsx`: due-today/overdue/upcoming grouped across all plants (FR-005), overdue styled distinct and never hidden/auto-completed (FR-007), one-action completion records log + recalculates next due (FR-006, domain §5)
- [x] T020 [P] [US2] Contract tests `tests/contract/notification.test.tsx`: notification service honors opt-in (`data-model.md` → `Settings.notificationsEnabled`, default false), delivers once per due activity with same-due-date dedupe, sends nothing while overdue (FR-016, spec Clarifications Q2), scheduling works with permission denied

### Implementation for User Story 2

- [x] T021 [US2] Implement `src/components/overview/` (`OverviewScreen.tsx`: date-grouped projection from `useLiveQuery` + `domain.dueState`; `TaskRow.tsx` one-action complete → `completeActivity` + careLog add) to make T019 green (FR-005/006/007)
- [x] T022 [US2] Implement `src/services/notification.ts` (`NotificationPort` web impl: permission request, single-shot notify + in-memory dedupe per due date; no server) to make T020 green
- [x] T023 [US2] Implement `src/components/settings/SettingsScreen.tsx` reminders toggle wired to the settings repository (explicit opt-in UX, denied-permission message; FR-016) — export/import actions arrive in Phase 7

**Checkpoint**: US1 + US2 both functional independently

---

## Phase 5: User Story 3 — Get care information and tips (Priority: P3)

**Goal**: Per-plant species info + tips with visible attribution, cached for
offline with visible staleness/failure states.

**Independent Test**: Open a plant detail — info with source + fetched date;
go offline, reload — cached info + failure banner while plan/tasks work
(quickstart scenario 3).

### Tests for User Story 3 (write FIRST, verify RED)

- [x] T024 [P] [US3] Contract tests `tests/contract/enrichment.test.ts`: bundled-first adapter returns info (watering/light/temperature) + tips with attribution strings; cache row id is `${speciesId}::${sourceId}` with `sourceId` in enum per `data-model.md` → `CareInfoCache.id` / `CareInfoCache.sourceId`; `fetchedAt` recorded (data-model.md → `CareInfoCache.fetchedAt`) (FR-008/009)
- [x] T025 [P] [US3] Component tests `tests/component/plant-detail-info.test.tsx`: attribution (source name + URL + fetched date) visible per info block (FR-009), offline path shows cache marked with last-fetch date + visible refresh-failure banner, nothing silently stale (FR-010)

### Implementation for User Story 3

- [x] T026 [US3] Implement `src/services/enrichment.ts`: `CareInfoPort` interface + bundled adapter (info/tips from seed `careBaseline` + `sourceNote`, attribution "bundled catalog"), fetch → cache upsert → offline read from cache; fetch failure surfaces, never swallowed (constitution principle V) — to make T024 green
- [x] T027 [US3] Implement `src/components/plant-detail/InfoSection.tsx` (+ tips list, empty state "No tips yet for this plant") to make T025 green
- [x] T028 [US3] Verify the offline scenario end-to-end per quickstart scenario 3 (DevTools offline: shell serves from SW precache — T004 — plant data, plan, and cached tips work in ≤10 s; banner shows; zero console errors) and fix any precache gaps

**Checkpoint**: US1–US3 functional; offline works

---

## Phase 6: User Story 4 — Keep the plan honest: adjust & look back (Priority: P4)

**Goal**: Per-plant interval adjustments affect only futures; full immutable
history; plant edit + confirmed delete.

**Independent Test**: Adjust one interval → future changes, history intact;
history lists all completions; delete removes plant + history after confirm
(quickstart scenario 4 + edge cases).

### Tests for User Story 4 (write FIRST, verify RED)

- [x] T029 [P] [US4] Component tests `tests/component/plant-detail-admin.test.tsx`: interval adjustment recomputes future next-due only via `domain.adjustActivity`, history untouched (FR-011), history lists type/date/note with no edit affordance (FR-012, `data-model.md` → CareLogEntry immutability), delete requires explicit confirm and cascades (FR-015, storage rule 3)

### Implementation for User Story 4

- [x] T030 [US4] Implement `src/components/plant-detail/AdjustPlanControl.tsx`: per-activity interval editor bounded by `data-model.md` → `PlantActivityState.intervalDays` (int ≥ 1; effective = adjustment, else `Species.careBaseline` value; watering stays required) to satisfy T029
- [x] T031 [US4] Implement `src/components/plant-detail/HistorySection.tsx` (list from `careLog.byPlant`, ordered desc) and edit/delete flow in `src/components/plant-detail/` (`EditPlantDialog.tsx` with `Plant.displayName`/`Plant.location` validation, `ConfirmDialog` → plants.delete cascade) — complete T029
- [x] T032 [US4] Verify backlog edge case: fabricate long-overdue fixtures → overview groups stale backlog fully visible, marking one done clears just it (spec Edge Cases; FR-007)

**Checkpoint**: All four user stories functional independently

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Portability, polish, and final validation across all stories.

- [x] T033 Write failing contract tests `tests/contract/export.test.ts` for `contracts/export-format.md` invariants 1–6: format string + version literal check, ISO dates (`YYYY-MM-DD`), `plants[]` empty legal, `speciesId` null-or-slug with slug-missing → species-unknown degradation, settings/`enrichmentApiKey` NEVER exported (data-model.md → `Settings.enrichmentApiKey`)
- [x] T034 Implement `src/data/export.ts` to make T033 green: export → Blob download; import with schema-validate-BEFORE-mutation (specific first-error message), two-step confirm via `ConfirmDialog`, replace-all semantics, `nextDueAt` recomputed — never trusted from file (export-format.md rule 4), fresh UUIDs on collision
- [x] T035 [P] Wire settings screen completion: export/import actions (T034) + device-data first-run notice ("data lives on this device — export a backup"; spec Edge Cases) in `src/components/settings/SettingsScreen.tsx`
- [x] T036 [P] Accessibility & responsive pass (FR-017): labelled inputs, focus-visible states, keyboard operability of complete/delete/confirm, portrait+landscape layouts on phone/desktop widths; dark-mode token check
- [x] T037 [P] Empty-state & copy sweep: "Add your first plant" CTA, no-history and no-tips states, overdue-first ordering on overview (FR-005/007 polish)
- [x] T038 [P] Write `README.md`: run/test instructions from quickstart.md, stack summary, local-first rationale, PWA→Android packaging note (research §R7), Power Automate follow-up pointer (research §R6); add `.gitignore` (node_modules, dist, coverage)
- [x] T039 Final validation gate: run full `quickstart.md` scenarios 1–6; `npm test` green; `npm run lint` zero findings; grep for empty `catch` blocks (constitution principle V); dependency list in `package.json` matches plan.md exactly (5 runtime deps, principle III)

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: starts immediately; T001 done first, then T002–T006 run in parallel
- **Foundational (Phase 2)**: after Setup. Strict TDD pairs: T007→T008, T009→T010, T011→T012, then T013 (shell) last
- **US phases 3–6**: after Foundational, in priority order US1→US4 (each is independently testable once Foundational is done; US2–US4 integrate with US1's plant data as they go)
- **Polish (Phase 7)**: after US4. Final gate T039 last

### Story-to-story dependencies (intentional, minimal)

- US2 overview renders live plant data → uses US1's schema, not its UI; usable with fixtures
- US3 detail info extends US1's `PlanSection` page; US4 admin section extends the same page — both integrate after US1's layout exists
- No story rewrites another story's files; all share only `src/components/shared/`

### Parallel opportunities

- Phase 1: T002–T006 five ways
- Phase 2: contract/unit test RED tasks (T007/T009/T011) can be authored while T008's predecessor runs — but a GREEN task only starts after its RED twin passes
- Story tests (T014/T015, T019/T020, T024/T025, T029) run in parallel within each phase
- Phase 7: T035–T038 four ways

---

## Parallel Example: Foundational

```bash
# RED first (three test-writers in parallel, different files):
T007 tests/unit/schedule.test.ts
T009 tests/unit/search.test.ts
T011 tests/contract/storage.test.ts
# then their GREEN counterparts strictly in order:
T008 → T010 → T012 → T013
```

---

## Implementation Strategy

### MVP First (Setup + Foundational + US1)

1. Phases 1–2 → foundation
2. Phase 3 (US1) → **STOP & VALIDATE**: quickstart scenario 1 passes; a
   plant can be added and its plan seen. That is the demo-able MVP
3. Ship/deploy if ready

### Incremental Delivery

1. MVP (above) → demo
2. + US2 → daily-use loop works (overview, complete) → demo
3. + US3 → tips, attribution, offline → demo
4. + US4 → adjustments & history → demo
5. + Phase 7 → export/import, polish, final gate.

Each increment keeps all previous stories green (`npm test` per task).

### Notes

- Verify RED before GREEN for every TDD pair — the constitution gate blocks
  tests-after-code
- Stop at checkpoints to validate stories independently
- Avoid touching shared files across stories in the same sitting; `shared/`
  primitives exist so stories do not collide
- No stored task lifecycle exists (data-model.md) — beware of inventing one
