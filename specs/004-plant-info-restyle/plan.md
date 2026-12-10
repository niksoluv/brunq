# Implementation Plan: Plant Info Page Restyle

**Branch**: `004-plant-info-restyle` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/004-plant-info-restyle/spec.md`

## Summary

Restyle the single-plant detail page into the reference pattern: one leading card pairing the plant's identity (display name, scientific name as secondary text) with the care schedule — one row per tracked activity whose next-due date is color-coded by activity type and whose overdue/due-today state keeps non-color emphasis — and a right-edge rail of circular icon action buttons that complete the corresponding activity through the existing one-action completion contract (`completeCareActivity`, same transaction as the Overview screen). The remaining sections (edit/delete, enrichment care information, plan adjustments, history) adopt the same card and typography treatment with all behavior preserved, riding the existing light/dark adaptive theme and English text. No storage-schema, dependency, or external-service change; icons are hand-rolled inline SVGs on MUI's built-in `SvgIcon`.

## Technical Context

**Language/Version**: TypeScript 5.7 (strict), React 18.3.1, Vite 6, Node.js ≥ 20 — existing toolchain, unchanged.

**Primary Dependencies**:

| Dependency | Problem it solves |
|---|---|
| Material UI through `src/design/` | The card, typography, pill, and button language already exists; the new circular action buttons build on MUI `IconButton`/`SvgIcon`, which ship inside the already-installed `@mui/material` package. |
| `dexie-react-hooks` live queries | The schedule rows and dates re-render immediately after a completion write, with no added state-management dependency. |
| Existing design atoms (`Card`, `Typography`, `Stack`, `StatusPill`, `Button`, `Banner`) | The restyled page extends the established public design surface instead of introducing parallel styling. |

No new runtime or test dependency is planned. Hand-rolled activity-type glyphs replace an icon package (research R2).

**Storage**: None — this feature writes only what existing flows already write. Completion reuses `completeCareActivity` (plants + careLog transaction); no schema change, no migration, no new store, no export/backup change (see `data-model.md`).

**Testing**: Vitest 2, Testing Library, jsdom, fake-indexeddb. Tests written and observed failing before each implementation unit. Playwright smoke tooling remains for the manual end-to-end journey. Baseline: the suite passes on the current working tree, including the uncommitted 003 follow-up changes.

**Target Platform**: Existing installable browser PWA on current desktop and mobile browsers; no backend.

**Performance Goals**: The schedule card is a local render of already-loaded rows — no network requests are added anywhere on the page; a completion's resulting date change appears on the next reactive render tick without manual reload.

**Constraints**: All FR-009 behaviors/states preserved verbatim (edit/delete with confirmation, interval adjustments 1–365 with manual-activity addition, bundled + Perenual information states including the in-flight cadence-suggestion card, history with the follow-up's explicit correction affordances — see the amendment below); only existing theme tokens — no fixed dark scheme, no photo backgrounds, no new palette entries; UI text stays English; every circular button carries an accessible name naming the activity and plant; scope is this page only (no care-hub screen, no room grouping, no sort control); the working tree's uncommitted 003 follow-up work is kept intact, never reverted or absorbed.

**Scale/Scope**: One personal user/device; one screen redesigned (`#/plant/:id`); one leading card component replacing `PlanSection`; two new design atoms plus one backward-compatible atom extension and one color-role mapping.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Spec-Driven | Specification 004 is complete with scope decisions recorded from the user (info page only, new feature, adaptive themes, English); this plan and design artifacts precede tasks and production code. | ✅ PASS |
| II. Test-First | Research R5 and the planned ordering require failing component tests (schedule colors, action rail, accessible names, failure message, both schemes) before implementation; existing suites guard FR-009 regressions. | ✅ PASS |
| III. Simplicity | Single existing project; zero new dependencies (circular buttons hand-rolled on MUI `IconButton`/`SvgIcon`); `PlanSection` is replaced rather than layered; no state library, no new palette tokens, no icon package. | ✅ PASS |
| IV. Modular by Contract | New design-surface additions are contracts documented in `contracts/design-layer.md`; the page composition and completion reuse are documented in `contracts/plant-detail-ui.md`; completion goes through the existing `completeCareActivity` contract, never through direct DB writes from the UI. | ✅ PASS |
| V. Observable Failures | A failed completion shows a specific, user-comprehensible message and preserves the pre-tap schedule (the reused transaction guarantees this); busy state disables the single tapped action; no silent handlers are added. | ✅ PASS |
| Quality Standards | All user-facing text stays English and is part of the definition of done; no secrets or local paths enter artifacts; strict typecheck/lint/build gates remain release requirements. | ✅ PASS |

**Post-design re-check (after Phase 1)**: ✅ PASS. `data-model.md`, `contracts/`, and `quickstart.md` preserve the single-project/test-first design: no storage change, new UI capability flows exclusively through documented design-layer and completion contracts, failures surface visibly, and both color schemes are first-class validation targets. No unresolved clarification remains. Complexity Tracking remains empty.

## Follow-up amendment (2026-12-10, user request)

The page additionally supports **correcting entries**: watering/fertilizing rows
edit interval, next-due date, and last-completed date inline on the leading card
(validated; written through `plantsRepository.update`), and history entries can
have their date/note edited or be deleted behind a confirmation (through
`careLogRepository.update/delete`, which this amendment adds). This supersedes the
earlier insert-only history *UI affordance*; the storage schema, row shapes, and
export/backup behavior are unchanged. Recorded in spec FR-012, contracts
§2 "Inline entry editing", and tasks Phase 7.

## Project Structure

### Documentation (this feature)

```text
specs/004-plant-info-restyle/
├── plan.md                    # This file (/speckit-plan command output)
├── research.md                # Phase 0 output (/speckit-plan command)
├── data-model.md              # Phase 1 output (/speckit-plan command)
├── quickstart.md              # Phase 1 output (/speckit-plan command)
├── contracts/
│   ├── design-layer.md        # New/extended public design-surface elements
│   └── plant-detail-ui.md     # Page composition, completion, and regression contract
└── tasks.md                   # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/
├── components/plant-detail/
│   ├── PlantDetailScreen.tsx   # Leading card first; own title/location lines retire into the card
│   ├── ScheduleCard.tsx        # Identity header + colored schedule rows + action rail (replaces PlanSection.tsx)
│   ├── InfoSection.tsx         # Behavior unchanged; shared card/typography treatment
│   ├── AdjustPlanControl.tsx   # Behavior unchanged
│   ├── HistorySection.tsx      # Behavior unchanged
│   ├── EditDeleteSection.tsx   # Behavior unchanged
│   └── SpeciesMatchPicker.tsx  # Unchanged
├── design/
│   ├── atoms/
│   │   ├── ActivityAction.tsx  # NEW: circular one-tap per-activity action button
│   │   ├── ActivityIcon.tsx    # NEW: inline-SVG glyph per activity type
│   │   └── Typography.tsx      # EXTENDED: optional color role (backward compatible)
│   ├── activityColor.ts        # NEW: activity type → date color-role mapping
│   └── index.ts                # Exports the new public surface
├── data/repositories.ts        # completeCareActivity reused as-is; no changes
└── domain/                     # schedule.ts due-state/interval rules reused; no changes

tests/
└── component/                  # Schedule card, action rail, a11y names, failure path,
                                # per-type colors, both schemes; FR-009 regression coverage
```

**Structure Decision**: Extend the existing single-project feature modules. The redesign lives in one new leading-card component plus two small design atoms; everything else on the page is a visual-treatment adjustment of existing components whose behavior and tests stay in place. All persistent writes continue through repository contracts — the UI never reaches around them.

## Complexity Tracking

No constitutional violations or additional complexity require justification.
