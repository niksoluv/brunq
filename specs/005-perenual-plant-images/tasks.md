---
description: "Task list for 005-perenual-plant-images"
---

# Tasks: Perenual Plant Images & Provider Links

**Input**: Design documents from `/specs/005-perenual-plant-images/`

**Prerequisites**: plan.md (required), spec.md (required), research.md,
data-model.md, contracts/perenual-images.md, contracts/plant-imagery-ui.md,
quickstart.md

**Tests**: REQUIRED — the constitution (Test-First, NON-NEGOTIABLE) mandates
failing tests before every implementation task. Each implementation task below
is preceded by a test task that must be observed failing.

**Organization**: Tasks are grouped by user story so each is an independently
testable increment: US1 (plants-list thumbnails) → US2 (info-page hero + credit)
→ US3 (provider page link).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Exact file paths are included in every task

## Path Conventions

Single project (per plan.md): `src/` and `tests/` at repository root.

<!-- ===================================================================== -->

## Phase 1: Setup

**Purpose**: Confirm the starting state before any feature work.

- [x] T001 Verify a green baseline before touching any file: run `npm test`,
      `npm run typecheck`, `npm run lint`, `npm run build` on the current working
      tree (HEAD `8171947`; the only untracked content is `specs/005-*`). Record
      the results; if anything is red, stop and resolve before T002. No file
      changes in this task.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The validated image data and the two shared design atoms every
story consumes. No user story can start until this phase is green.

**Checkpoint**: image normalization, provider-URL derivation, and the shared
atoms are implemented and their failing-first tests pass.

### Tests for the foundational layer (write FIRST, observe failing)

- [x] T002 [P] Failing unit tests for `default_image` normalization in
      tests/unit/perenual-mapping.test.ts (contracts/perenual-images.md §2):
      hero/thumbnail variant preference chains, https-only and
      credential-free URL rejection with fallback to the next candidate, missing
      license fields, missing/null/non-object image → undefined without throwing,
      and details staying valid. Cover `data-model.md §PerenualImage.url`,
      `§PerenualImage.thumbnailUrl`, `§PerenualImage.licenseName`, and
      `§PerenualImage.licenseUrl`. Observe failing.
- [x] T003 [P] Failing unit tests for `perenualSpeciesPageUrl(externalId)` in
      tests/unit/perenual-links.test.ts (contracts/perenual-images.md §3): the
      exact public species URL for a positive integer, `undefined` for zero,
      negatives, non-integers, non-numbers, and unsafe integers; no credential,
      query key, or `/api/` segment. Observe failing.
- [x] T004 [P] Failing atom tests in tests/design/PlantImage.test.tsx and
      tests/design/ExternalLink.test.tsx (contracts/plant-imagery-ui.md §1–§2):
      `PlantImage` renders the image when `src` exists with the caller's alt and
      a fixed-aspect slot (`data-image-state="image"`), renders the placeholder
      with no `src` or after a load error (`data-image-state="placeholder"`,
      accessible "no photo" name), and never emits a broken image; `ExternalLink`
      renders a real link with `target="_blank"`, `rel="noopener noreferrer"`,
      `data-external="true"`, and the visible label. Observe failing.

### Implementation for the foundational layer

- [x] T005 [P] Add the optional `PerenualImage` value object and the
      `PerenualSpeciesDetails.image` field in src/data/db.ts exactly per
      `data-model.md §PerenualImage` and `§PerenualSpeciesDetails.image` (no
      schema version change, no new store). Makes the type half of T002 compile.
- [x] T006 Implement `mapDefaultImage` and wire it into `mapSpeciesDetails` in
      src/services/perenual-mapping.ts (contracts/perenual-images.md §2;
      `data-model.md §PerenualImage.url`, `§PerenualImage.thumbnailUrl`,
      `§PerenualImage.licenseName`, `§PerenualImage.licenseUrl`): never throw
      for image data, fall back through the documented candidates, and emit no
      raw provider object. Makes T002 pass.
- [x] T007 [P] Implement `perenualSpeciesPageUrl` in src/services/perenual-links.ts
      (contracts/perenual-images.md §3). Makes T003 pass.
- [x] T008 Implement `PlantImage` in src/design/atoms/PlantImage.tsx and export
      it from src/design/index.ts (contracts/plant-imagery-ui.md §1): lazy,
      async-decoded, `referrerPolicy="no-referrer"` image in a fixed-aspect slot;
      themed placeholder on missing source or load error; `data-image-state`.
      Makes the PlantImage half of T004 pass.
- [x] T009 [P] Implement `ExternalLink` in src/design/atoms/ExternalLink.tsx and
      export it from src/design/index.ts (contracts/plant-imagery-ui.md §2):
      `target="_blank"`, `rel="noopener noreferrer"`, `data-external="true"`.
      Makes the ExternalLink half of T004 pass.
- [x] T010 Verify the foundational checkpoint: run the three new test files plus
      `npm run typecheck` and `npm test`; all green. **Checkpoint**: no user
      story work starts before this passes.

---

## Phase 3: User Story 1 — Plant photos on the plants page (Priority: P1) 🎯 MVP

**Goal**: Every plants-list card shows its confirmed Perenual match's cached
image as a small thumbnail with a short provider credit, or a neutral placeholder
— never a broken image.

**Independent Test**: Seed plants with and without a confirmed match/cached
image; open the plants page and confirm thumbnails, the short credit, placeholders,
alt text, identity behavior, and unchanged navigation/keyboard/ordering.

### Tests for User Story 1 (write FIRST, observe failing)

- [x] T011 [P] [US1] Failing component tests in
      tests/component/plant-list-images.test.tsx (contracts/plant-imagery-ui.md
      §3): a matched plant with an identity-checked cached image shows the
      thumbnail (`thumbnailUrl`) with alt = `plantTitle` and the short
      `Photo: Perenual` credit; unmatched/no-snapshot/no-image plants show the
      placeholder with no credit and issue no image request; a snapshot whose
      `externalSpeciesId` no longer matches the confirmed `selectedId` is never
      shown; existing navigation/keyboard activation still opens the plant.
      Observe failing.

### Implementation for User Story 1

- [x] T012 [US1] Extend the plants-list live read in
      src/components/plant-list/PlantListScreen.tsx to join plants → species →
      identity-checked snapshot and return the display rows described by
      `data-model.md` "Read models → Plant list row" (contracts/plant-imagery-ui.md
      §5); no new repository API, no API request.
- [x] T013 [US1] Render the thumbnail, the short `Photo: Perenual` credit, and the
      placeholder in src/components/plant-list/PlantListScreen.tsx using the
      `PlantImage` atom, with alt = `plantTitle` and the placeholder's accessible
      name per contracts/plant-imagery-ui.md §3/§6; preserve card navigation,
      keyboard activation, ordering, badges, and the empty state. Makes T011 pass.
- [x] T014 [US1] Verify US1: run `npm test`; manually walk quickstart §2 steps 1
      and 7 for the plants list. **Checkpoint**: MVP — list thumbnails are
      usable and independently validated.

---

## Phase 4: User Story 2 — Info-page hero photo and credit (Priority: P1)

**Goal**: The leading card on the plant info page shows the cached hero image
with the plant name as its accessible description, plus a provider/license
credit; plants without cached content show the placeholder.

**Independent Test**: Open a matched plant with cached image and license
metadata; confirm hero image, alt, credit and license link; open a plant without
cached content and confirm the placeholder and no credit.

### Tests for User Story 2 (write FIRST, observe failing)

- [x] T015 [P] [US2] Failing component tests appended to
      tests/component/schedule-card.test.tsx (contracts/plant-imagery-ui.md §4):
      hero image rendered from `PerenualImage.url` with alt = `plantTitle`
      (`data-model.md §PerenualImage.url`); credit `Photo: Perenual` with the
      license name and license link when `§PerenualImage.licenseName` /
      `§PerenualImage.licenseUrl` exist (`data-license-url`), provider-only when
      they do not; placeholder and no credit when no image; an image error swaps
      to the placeholder while the page and schedule rows stay intact. Observe
      failing.

### Implementation for User Story 2

- [x] T016 [US2] Extend src/components/plant-detail/PlantDetailScreen.tsx to read
      the identity-checked provider snapshot (existing
      `careInfoRepository.perenualSnapshot`) and pass the optional hero image
      into `ScheduleCard`, per `data-model.md` "Read models → Plant detail view"
      and contracts/plant-imagery-ui.md §4–§5.
- [x] T017 [US2] Render the hero `PlantImage`, the credit line, and the license
      link in the header of src/components/plant-detail/ScheduleCard.tsx
      (contracts/plant-imagery-ui.md §4/§6; `data-model.md §PerenualImage.url`,
      `§PerenualImage.licenseName`, `§PerenualImage.licenseUrl`), above the
      existing name/botanical/location block and without disturbing the schedule
      rows, action rail, inline editor, or failure banner. Makes T015 pass.
- [x] T018 [US2] Verify US2: run `npm test`; manually walk quickstart §2 steps 2
      and 7 for the info page. **Checkpoint**: stories 1 and 2 both work
      independently.

---

## Phase 5: User Story 3 — Link to the Perenual plant page (Priority: P2)

**Goal**: A matched plant's info page shows a visible `View on Perenual` link to
the public species page, opened in a new tab; unmatched plants show none; no
credential ever appears in the address.

**Independent Test**: Open a matched plant, activate the link, and confirm the
correct public species URL in a new tab without a key; open an unmatched plant
and confirm the link is absent.

### Tests for User Story 3 (write FIRST, observe failing)

- [x] T019 [US3] Failing component tests appended to
      tests/component/schedule-card.test.tsx (contracts/plant-imagery-ui.md §4):
      a matched plant renders a visible `View on Perenual` link with
      `href={perenualSpeciesPageUrl(selectedId)}`, `target="_blank"`,
      `rel="noopener noreferrer"`, no credential/`key=`/`/api/` in the address;
      an unmatched plant renders no provider link. Observe failing.

### Implementation for User Story 3

- [x] T020 [US3] Derive and pass the provider page URL from
      src/components/plant-detail/PlantDetailScreen.tsx using
      `perenualSpeciesPageUrl` only when the species has a confirmed
      `perenual.state === "matched"` with a numeric `selectedId`
      (contracts/perenual-images.md §3; contracts/plant-imagery-ui.md §5).
- [x] T021 [US3] Render the `View on Perenual` `ExternalLink` in
      src/components/plant-detail/ScheduleCard.tsx (contracts/plant-imagery-ui.md
      §4), with an English accessible name that includes the new-tab behavior.
      Makes T019 pass.
- [x] T022 [US3] Verify US3: run `npm test`; manually walk quickstart §2 step 3.
      **Checkpoint**: all three stories independently functional.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Backup/export safety, scheme coverage, docs, and final validation.

- [x] T023 [P] Extend tests/contract/export.test.ts with a cached snapshot that
      carries an image plus license fields and assert the export contains neither
      the image URLs nor the license metadata (contracts/perenual-images.md §4;
      spec FR-011), and that species definitions in the backup are unchanged.
- [x] T024 [P] Extend tests/component/plant-detail-screen.test.tsx to render the
      whole page with a cached image under both schemes (light + dark), asserting
      the hero, credit, and provider link are present and no new palette value is
      introduced (spec FR-010/FR-011).
- [x] T025 Update README.md: remove the "No photos" scope line and document the
      plants-list thumbnails, info-page hero/credit, and `View on Perenual` link
      (docs only).
- [x] T026 Run quickstart.md end-to-end (automated commands plus the manual
      journey, including blocked-image and offline cases) and fix any finding
      with a failing test first (constitution II). Final release gates:
      `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` all green;
      confirm no credential appears in any DOM attribute, URL, or artifact.

---

## Phase 7: Review-driven fixes

**Purpose**: Corrections requested by the independent reviewer after the
initial implementation and validation.

- [x] T027 Fix the stale-identity render guard in
      src/components/plant-detail/PlantDetailScreen.tsx: pass the cached image
      only while the retained snapshot's `externalSpeciesId` still equals the
      current confirmed `selectedId`, and add mounted match-change/clear tests
      in tests/component/plant-detail-screen.test.tsx.
- [x] T028 Render name-only and URL-only license metadata (visible fallback
      label "License"), give the license `ExternalLink` a new-tab accessible
      name, and cover name+URL, name-only, and URL-only cases in
      tests/component/schedule-card.test.tsx.
- [x] T029 Use `plantTitle(plant, species)` for the list thumbnail `alt` while
      keeping the species-less visible title/species line, add the associated
      accessibility test in tests/component/plant-list-images.test.tsx, add
      explicit hero-wait timeouts in tests/component/plant-detail-screen.test.tsx,
      and correct provider-link sourcing in contracts/data-model/README.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 blocks everything.
- **Foundational (Phase 2)**: after T001; blocks US1–US3.
- **US1 (Phase 3)**, **US2 (Phase 4)**, **US3 (Phase 5)**: after T010.
  US1 and US2 touch different screens and can proceed in parallel; US3 modifies
  `ScheduleCard.tsx` alongside US2, so US3's implementation follows US2's
  (its tests may be written after US2's to avoid the same-file conflict).
- **Polish (Phase 6)**: after all desired stories.
- **Review-driven fixes (Phase 7)**: after Phase 6; reviewer-requested
  corrections that keep the feature behavior locked by tests.

### User Story Dependencies

- **US1 (P1)**: independent after Foundational (list screen only).
- **US2 (P1)**: independent after Foundational (detail screen + card).
- **US3 (P2)**: after US2 (same `ScheduleCard.tsx`); otherwise independent.

### Within Each User Story

- Tests are written and observed FAILING before their implementation (TDD).
- Data layer and atoms precede the screen wiring that consumes them.
- Each story's verify task closes the story before moving on.

### Parallel Opportunities

- Foundational tests T002/T003/T004 are independent files → parallel.
- Atoms T008/T009 touch different files → parallel.
- US1 tests (T011) and US2 tests (T015) are different files → parallel.
- Polish T023 and T024 are different files → parallel with docs T025.

---

## Parallel Example: Foundational Phase

```bash
# Three independent failing-test surfaces:
Task: "T002 normalization tests in tests/unit/perenual-mapping.test.ts"
Task: "T003 URL derivation tests in tests/unit/perenual-links.test.ts"
Task: "T004 atom tests in tests/design/PlantImage.test.tsx + ExternalLink.test.tsx"

# Then the two independent atoms:
Task: "T008 PlantImage in src/design/atoms/PlantImage.tsx"
Task: "T009 ExternalLink in src/design/atoms/ExternalLink.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. T001 baseline → 2. T002–T010 foundational → 3. T011–T013 thumbnail wiring →
4. T014 checkpoint. **STOP and VALIDATE**: the plants page shows real photos.

### Incremental Delivery

1. Foundational → validated image data + atoms.
2. US1 → list thumbnails (MVP). 3. US2 → info-page hero/credit.
4. US3 → provider page link. 5. Polish → backup safety, schemes, docs, gates.

### Single-Developer Flow

Run strictly in task-ID order; [P] markers are opportunities, not requirements.
Commit after each logical group (the repo's phase-commit pattern).

---

## Notes

- [P] tasks = different files, no dependencies.
- Verify each test fails before implementing; never mark a task complete with
  failing tests (constitution quality gate).
- Provider content is read only from identity-checked cached snapshots; never
  add an API request on render or a credential to an image/link.
- The feature supersedes 003's "ignore images / no remote images" scope for plant
  display; do not edit 003 artifacts.
- Constrained fields cite `data-model.md` `Entity.field` in their implementing
  tasks; follow those citations instead of restating constraints.
