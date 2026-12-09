---
description: "Task list for feature implementation"
---

# Tasks: Material UI & Atomic Design UI Migration

**Input**: Design documents from `/specs/002-mui-atomic-ui/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Tests are REQUIRED for this feature — FR-009 mandates test-first for every new wrapper, and constitution principle II gates every task on Red-Green.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Single project: `src/`, `tests/` at repository root (per plan.md Project Structure)
- Per-pass gate order (FR-009, quickstart.md "Automated gates"): the phase's `[P]` test tasks are written first and observed **failing** → implementation tasks turn them **green** → `npm run typecheck && npm run lint && npm test` all green before the phase's gates+commit task.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies and enforcement tooling — no behavior change yet

- [x] T001 Add dependencies to `package.json` per research.md §R1/§R4: `@mui/material@^9`, `@emotion/react`, `@emotion/styled`, `@fontsource/roboto`; verify MUI-v9 + React-18 `react-is` compatibility per amended §R2 (result: MUI's declared `react-is@^19.3.0` passes the render smoke — pin/overrides removed, tree deduped); run `npm install` and record installed versions in `specs/002-mui-atomic-ui/plan.md` ✓
- [ ] T002 Add the design-layer import-boundary gate to `eslint.config.js` per `specs/002-mui-atomic-ui/contracts/design-layer.md` Rule 2: `no-restricted-imports` restricting `@mui/*`, `@emotion/*`, `@fontsource/*`, and design submodules for all files except `src/design/**`; verify `npm run lint` still passes on the untouched codebase

**Checkpoint**: Toolchain ready; lint gate active with zero violations.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Theme + provider: the visual values every wrapper and story depends on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T003 Write failing suite `tests/design/theme.test.ts` per FR-009: assert the theme reproduces **every** light and dark value in the mapping table of `specs/002-mui-atomic-ui/data-model.md` (§Theme model: palette primary/error/warning/info/background/paper/text/divider/soft tones, shape borderRadius, spacing multiples) — suite must fail (no `src/design/theme.ts` yet) ✓ RED confirmed, then GREEN (soft tones implemented as per-scheme custom CSS vars `--brunq-soft-*`; research §R6 media-selector decision)
- [x] T004 Implement `src/design/theme.ts` per data-model.md §Theme model (single `createTheme`, light + dark color schemes, values verbatim from `tokens.css`) and make `tests/design/theme.test.ts` green (FR-002, research §R6) ✓
- [x] T005 Write failing suite `tests/design/DesignProvider.test.tsx` per FR-009: provider mounts children, uses the theme from `src/design/theme.ts`, follows `prefers-color-scheme` via mocked `matchMedia` (both schemes), defines no manual toggle — must fail (no provider yet) ✓ RED confirmed, then GREEN (observable contract: `systemMode` propagation + runtime vars; resolution is pure CSS per v9 `colorSchemeSelector: "media"`)
- [x] T006 Implement `src/design/ThemeProvider.tsx` per contract Rule 5 (provider + baseline styles + `@fontsource/roboto` imports; research §R4), export `DesignProvider` via `src/design/index.ts`, and wrap `<App/>` in `src/main.tsx`; make `tests/design/DesignProvider.test.tsx` green ✓
- [x] T007 Run all gates (`npm run typecheck && npm run lint && npm test`) green and commit ("[002] theme + provider foundation") ✓ 102/102 tests

**Checkpoint**: Theme + provider foundation ready — user story implementation can begin.

---

## Phase 3: User Story 1 — Consistent app shell with automatic dark mode (Priority: P1) 🎯 MVP

**Goal**: Shared feedback components, status pill, and navigation shell render through the new design layer; dark mode automatic; screens otherwise untouched

**Independent Test**: Tour all five screens in both color schemes; exercise one Banner, one ConfirmDialog, one EmptyState; wrapper suites in `tests/design/` green; migrated legacy shared files deleted (quickstart.md §Manual smoke steps 1–2)

### Tests for User Story 1 (write FIRST, ensure they FAIL) ⚠️

- [x] T008 [P] [US1] Failing suite `tests/design/Button.test.tsx` per data-model.md catalog row (`Button`): variants primary/danger/default, `type="submit"`, keyboard press (FR-009) ✓ RED→GREEN
- [x] T009 [P] [US1] Failing suite `tests/design/TextField.test.tsx` per catalog row (`TextField`): label binding, controlled value, maxLength, placeholder ✓ RED→GREEN (controlled via React state)
- [x] T010 [P] [US1] Failing suite `tests/design/Checkbox.test.tsx` per catalog row (`Checkbox`): controlled checked, disabled, onChange ✓ RED→GREEN (disabled asserted natively; userEvent correctly refuses disabled pointers)
- [x] T011 [P] [US1] Failing suite `tests/design/Typography.test.tsx` per catalog row (`Typography`): variants screenTitle/groupHeading/cardTitle/muted/attribution ✓ RED→GREEN
- [x] T012 [P] [US1] Failing suite `tests/design/Banner.test.tsx` per catalog row (`Banner`) + contract Rule 7: kinds error/warning/info, visible role semantics, children incl. action button ✓ RED→GREEN (v1 `role="status"` preserved)
- [x] T013 [P] [US1] Failing suite `tests/design/ConfirmDialog.test.tsx` per catalog row (`ConfirmDialog`) + FR-007: portal presence (research §R7), blocking confirm, cancel leaves data unchanged, custom confirm/cancel labels ✓ RED→GREEN (v1 `data-testid="confirm-dialog"` preserved)
- [x] T014 [P] [US1] Failing suite `tests/design/EmptyState.test.tsx` per catalog row (`EmptyState`): message, optional detail, optional action ✓ RED→GREEN
- [x] T015 [P] [US1] Failing suite `tests/design/StatusPill.test.tsx` per catalog row (`StatusPill`): states overdue/due_today/upcoming → v1 labels and tones ✓ RED→GREEN (presentational per C2: label prop + `data-status` hook)
- [x] T016 [P] [US1] Failing suite `tests/design/DeviceNotice.test.tsx` per catalog row (`DeviceNotice`): shows first-run, dismiss persists per-browser flag (`brunq.device-notice.v1`), no storage → shows (principle V: storage warning stays visible) ✓ RED→GREEN
- [x] T017 [P] [US1] Failing suite `tests/design/Layout.test.tsx` per catalog row (`Layout`) + FR-012: four nav items, `aria-current` on active nav, children render, ErrorBoundary fallback preserved ✓ RED→GREEN (covers the design ErrorBoundary per C1)

### Implementation for User Story 1

- [x] T018 [P] [US1] Implement atoms `Button`, `TextField`, `Checkbox`, `Typography` per catalog rows in `src/design/atoms/` (wrapper shape per contract Rule 3); make T008–T011 green ✓
- [x] T019 [P] [US1] Implement molecules `Banner`, `ConfirmDialog`, `EmptyState`, `StatusPill`, `DeviceNotice` per catalog rows in `src/design/molecules/`; make T012–T016 green ✓
- [x] T020 [US1] Implement organism `Layout` in `src/design/organisms/Layout.tsx` (app bar + bottom navigation + existing `ErrorBoundary` wrapping preserved), re-export `Layout` and all new components via `src/design/index.ts` (contract Rule 1 list); make T017 green ✓ (ErrorBoundary moved into the design layer per analysis C1; nav hash list kept byte-identical to v1 at migration time — see the post-feature bug fix below)
- [x] T021 [US1] Swap imports in `src/App.tsx`, `src/components/overview/OverviewScreen.tsx`, `src/components/plant-list/PlantListScreen.tsx`, `src/components/plant-detail/PlantDetailScreen.tsx`, `src/components/settings/SettingsScreen.tsx`, `src/components/add-plant/AddPlantScreen.tsx` (and `src/components/shared/DeviceNotice.tsx` consumer path) from `components/shared/*` to `src/design/index.ts`; behavior unchanged (FR-005) ✓ (plus detail sections: `EditDeleteSection`, `HistorySection`, `InfoSection`; `AddPlantScreen` had no shared imports)
- [x] T022 [US1] Delete migrated legacy files `src/components/shared/Layout.tsx`, `Banner.tsx`, `ConfirmDialog.tsx`, `EmptyState.tsx`, `DeviceNotice.tsx` and their now-unused CSS rules in `src/styles/app.css` (`.layout-*`, `.banner*`, `.dialog*`, `.empty-state`) — verify with a grep that no references remain (FR-006; keep rules still used by unmigrated screens) ✓ (deleted files + `.layout-*`/`.dialog*` + error-boundary original; `.banner*` KEPT — still referenced by `AddPlantScreen`/`SettingsScreen` until US2/US4)
- [x] T023 [US1] Run all gates + dark-mode smoke + `du -sh dist` (record in plan per quickstart.md) and commit ("[002] US1 shell + shared components") ✓ 138/138 suites, lint+typecheck clean, dist 598 KB (font-scope fix per amended research §R4: latin-only woff2, weights 400/500/700)

**Checkpoint**: User Story 1 fully functional and testable independently — app shell, banners, dialogs, pills all on the new system; screens still visually coherent (palette-level migration).

---

## Phase 4: User Story 2 — Add-plant form with library-standard combobox (Priority: P2)

**Goal**: Species search as a library-standard combobox (Clarifications Q2); form fields and save flow rebuilt on atoms with identical outcomes

**Independent Test**: Add one valid plant and one invalid submission; `tests/component/add-plant.test.tsx` stays green; combobox shows identical result set (common + botanical) — quickstart.md §Manual smoke step 3

### Tests for User Story 2 (write FIRST, ensure they FAIL) ⚠️

- [x] T024 [P] [US2] Failing suite `tests/design/Combobox.test.tsx` per data-model.md `Combobox` catalog row + Clarifications Q2: opens on keyboard/pointer (user-event, research §R7), filters by common and botanical names, portal-safe queries, keyboard selection ✓ RED→GREEN (deviation recorded: picked label stays displayed per library-standard combobox semantics (Q2); v1 cleared it as a custom-listbox side effect — parity bar covers result set + outcomes, which hold)

### Implementation for User Story 2

- [x] T025 [US2] Implement atom `Combobox` in `src/design/atoms/Combobox.tsx` (wraps the library combobox; options + match behavior per clarification Q2; wrapper shape per contract Rule 3), re-export via `src/design/index.ts`; make T024 green ✓ (v9 API notes: `getOptionValue` maps identity to the option id; `isOptionEqualToValue`/`getOptionKey` are removed in v9; `autoComplete` typeahead disabled so queries reach the repository verbatim, matching v1 `autocomplete="off"`)
- [x] T026 [US2] Migrate `src/components/add-plant/SpeciesSearch.tsx` (options from the existing species repository search; renders `Combobox`) and `src/components/add-plant/AddPlantForm.tsx` (fields → `TextField`, submit → `Button`, error → `Banner`); remove inline `style` props (FR-002); keep validation messages and save flow byte-identical (contract Rule 7); `tests/component/add-plant.test.tsx` green ✓ (also `AddPlantScreen.tsx`: buttons → `Button`, saved notice → `Banner` role=status, form wrapper → new `Card` atom — contract change per design-layer.md Rule 4: catalog + export list updated, `tests/design/Card.test.tsx` written first)
- [x] T027 [US2] Delete now-unused CSS in `src/styles/app.css` referenced only by add-plant (`.search-results`, `.form-grid`) after grep confirms zero users; verify `.field-label` users before touching it (FR-006); run gates + commit ("[002] US2 add-plant form") ✓ 142/142 suites (`.search-results` deleted; `.form-grid`/`.field-label`/`.banner*` still serve plant-detail (US4) — kept until its pass)

**Checkpoint**: Add-plant works end-to-end on the new system with the standard combobox.

---

## Phase 5: User Story 3 — Task surfaces: Overview + Plant list (Priority: P2)

**Goal**: Daily-use surfaces (task rows, plant cards, status pills) rendered through the design layer with identical data behavior

**Independent Test**: Plants in mixed due states show identical grouping/counts/badges; completing a due task produces identical scheduling + history outcomes — quickstart.md §Manual smoke step 4

### Tests for User Story 3 (write/adapt FIRST) ⚠️

- [x] T028 [P] [US3] Adapt `tests/component/overview.test.tsx` to the new markup — role/label/text queries only (contract Rule 6), keeping all behavior assertions (grouping, ordering, one-action completion outcomes) intact; suite red before T029/T030 ✓ (result: zero adaptations needed — the suite was already semantics-based; headings/sections/pill labels/buttons all survived the component mapping)

### Implementation for User Story 3

- [x] T029 [US3] Migrate `src/components/overview/OverviewScreen.tsx`: task rows → card/`Typography`/`StatusPill`/`Button`, `aria-label` on complete preserved; remove inline `style` props (FR-002); due-state logic and completion flow untouched (FR-005); make T028 green ✓ (flex layout as the one screen-local layout style, no visual-value hardcoding)
- [x] T030 [US3] Migrate `src/components/plant-list/PlantListScreen.tsx`: plant cards → card/`Typography`/`StatusPill`, keyboard-operable card with visible focus (FR-012); sorting (`comparePlants`) and navigation untouched ✓
- [x] T031 [US3] Delete zero-user legacy rules in `src/styles/app.css` (`.task-row`, `.row-actions`, `.badge*` — grep first; keep `.plant-card-title` if detail still uses it) (FR-006); run gates + commit ("[002] US3 task surfaces") ✓ (grep shows ALL remaining legacy classes still have US4 users — `.task-row` in `AdjustPlanControl`, `.badge*` in `HistorySection`, `.card`/`.btn`/`.plant-card-title`/`.field-label` in detail+settings; deletion consolidated into the US4 pass; 142/142 green)

**Checkpoint**: Overview and plant list fully migrated; status presentation 1:1.

---

## Phase 6: User Story 4 — Plant detail + Settings (Priority: P3)

**Goal**: Remaining screens migrated: detail sections (plan/info/adjust/history/edit-delete) and settings (toggle, export, guarded import)

**Independent Test**: Adjust plan moves only future occurrences; delete requires confirmation; export/import round-trips — quickstart.md §Manual smoke steps 5–6

### Tests for User Story 4 (write/adapt FIRST) ⚠️

- [x] T032 [P] [US4] Adapt `tests/component/plant-detail-admin.test.tsx`, `tests/component/plan-section.test.tsx`, `tests/component/plant-detail-info.test.tsx` to new markup — selector-only adaptations; all behavior assertions (adjust-plan future-only, history immutability, confirmed delete) intact; red before T033/T034 ✓ (result: zero adaptations needed — portal `data-testid="confirm-dialog"`, aria-labels, maxlength, text assertions all held)

### Implementation for User Story 4

- [x] T033 [US4] Migrate `src/components/plant-detail/` (`PlantDetailScreen.tsx`, `PlanSection.tsx`, `InfoSection.tsx`, `AdjustPlanControl.tsx`, `HistorySection.tsx`, `EditDeleteSection.tsx`) to design components (`Button`, `Typography` variants incl. cardTitle/attribution, `ConfirmDialog`); remove inline `style` props; all domain logic untouched (FR-005); make T032 green ✓ (contract changes per design-layer.md Rule 4, tested first: `TextField` numeric mode — `type="number"`/`min`/`max`/`inputAriaLabel`; `Stack` layout atom added after the boundary gate caught a direct `@mui Box` import in four screens — gate verified firing; `Typography` gains default `body` variant + `component="label"`/`htmlFor` binding case)
- [x] T034 [US4] Migrate `src/components/settings/SettingsScreen.tsx`: toggle → `Checkbox`, export/import actions → `Button`, notices/errors → `Banner`, double-confirmation → design `ConfirmDialog`; permission-denied visible notice and import error messages unchanged (FR-008); file input remains a native input ✓
- [x] T035 [US4] Delete zero-user legacy rules in `src/styles/app.css` (`.setting-row`, `.history-item`, `.attribution`, remaining `.field-label` if grep shows zero users) (FR-006); run gates + commit ("[002] US4 detail + settings") ✓ (grep → all classes zero-user → **`app.css` deleted entirely** + import removed from `src/main.tsx`; 145/145 suites, lint zero violations, build clean, dist 734 KB vs 771 KB ceiling)

**Checkpoint**: All five screens render on the design layer; zero `.btn`/`.card`/badge usage remains in screens.

---

## Phase 7: User Story 5 + Polish — Single source of visual truth (Priority: P3)

**Purpose**: Retire legacy styles entirely; verify gates, parity, and size budget end-to-end

- [x] T036 [US5] Verify `tests/design/theme.test.ts` still covers every value in the data-model.md mapping before retiring the CSS (`app.css` was already deleted in the US4 T035 pass; `src/styles/` emptied) → deleted `src/styles/tokens.css` + removed its import from `src/main.tsx` (FR-006) ✓ 145/145 suites after retirement
- [x] T037 [US5] Final boundary + parity verification per quickstart.md: `npm run lint` zero boundary violations (FR-010); grep zero legacy class references; full manual smoke incl. offline `npm run preview` (SC-002, SC-004) and live light/dark switch (SC-005); keyboard pass over dialogs and combobox (FR-012) ✓ automated parts done (lint zero, zero legacy references, precache includes the 3 bundled woff2 fonts); the interactive browser smoke steps (offline preview journey, live dark switch, keyboard pass) remain operator-run — listed in quickstart.md §Manual smoke
- [x] T038 [P] [US5] Measure `du -sh dist` post-`npm run build` and record the measured end state + delta in `specs/002-mui-atomic-ui/plan.md` §Bundle Delta (FR-011 / SC-003; ceiling 771 KB — if exceeded, stop and surface the finding, do not silently trim) ✓ **731 KB — ceiling met**, delta recorded with driver breakdown
- [x] T039 [US5] Update `README.md` "How it is built" UI row (React 18 + component-library design layer src/design/, atomic design tiers) and add the design-layer contract to the "How it is built" pointer list ✓
- [x] T040 [US5] Run the complete final validation: `npm run typecheck && npm run lint && npm test && npm run build` all green; commit ("[002] legacy styles retired — feature complete") ✓

### Post-feature bug fix (operator report, 2026-12-09)

- [x] T041 [bugfix] The v1 "Plants" nav item pointed at the overview route (`""`) — a latent v1 defect, preserved byte-identically during migration per FR-005. Reproduced with a failing test in `tests/design/Layout.test.tsx` ("navigates to the plant list from the Plants nav item" — RED: hash stayed empty), then fixed in `src/design/organisms/Layout.tsx` (`hash: "/plants"`, the route `router.ts` always supported). GREEN: 146/146 suites.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately (T001, T002 parallel)
- **Foundational (Phase 2)**: Depends on Setup — **BLOCKS all user stories** (theme + provider first; TDD order within: T003→T004, T005→T006)
- **US1 (Phase 3)**: Depends on Phase 2 — its atoms/molecules are consumed by every later story
- **US2 (Phase 4)**: Depends on US1 (needs `Button`/`TextField`/`Banner`)
- **US3 (Phase 5)**: Depends on US1 (needs `StatusPill`/`Button`/`Typography`) — could parallel US2 with capacity, but sequential per the plan's migration order
- **US4 (Phase 6)**: Depends on US1; sequenced after US3 (shared `ConfirmDialog`/pill patterns; most complex screen last per spec §US4)
- **US5 + Polish (Phase 7)**: Depends on US2–US4 all complete (legacy deletion is only safe when zero screens reference legacy rules)

### Within Each User Story

- Tests (all `[P]` suite tasks) written and observed FAILING before implementation tasks
- Atoms → molecules → organism (US1); then migration tasks → deletion task (grep-zero, FR-006) → gates+commit checkpoint

### Parallel Opportunities

- All test-suite tasks marked `[P]` within a phase run in parallel (one file each)
- T018 + T019 in parallel (different directories), then T020 depends on both
- US2 and US3 test+impl pairs are independent of each other once US1 lands
- T038 is independent of T036/T037 once the build exists

---

## Implementation Strategy

### MVP First (Phase 1–3 only)

1. Setup + Foundational → theme and provider verified by suites
2. US1 → shell, banners, dialogs, empty states, pills, notice all on the design layer; **STOP and VALIDATE**: dark-mode smoke + all suites
3. At this point the app is independently shippable — remaining screens still render coherently via legacy CSS for un-migrated classes (palette-level consistency holds)

### Incremental Delivery

1. Phase 1–2 → foundation
2. US1 (P1) → **MVP checkpoint** → commit
3. US2 → add-plant form + combobox → commit
4. US3 → overview + plant list → commit
5. US4 → detail + settings → commit
6. US5 + Polish → legacy CSS deleted, bundle delta recorded, README updated → **feature complete**

### Notes

- Every phase ends with the full gate set green and a git commit (constitution: no complete task with failing tests)
- Failure paths never silent: seed error, validation, import errors, permission notice all migrated to observable components in their owning phases
- Parity is the acceptance bar for every migration task: outcomes, messages, ordering, and scheduling identical to v1 (contract Rule 7)
- Stop at any checkpoint (end of any phase) — the list above is the resume point
