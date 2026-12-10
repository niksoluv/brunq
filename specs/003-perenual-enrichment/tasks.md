---

description: "Task list for Perenual Plant Enrichment"
---

# Tasks: Perenual Plant Enrichment

**Input**: Design documents from `/specs/003-perenual-enrichment/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Mandatory under constitution principle II. Write the listed tests first, confirm they fail for the intended reason, then implement; keep all existing tests green.

**Organization**: Tasks are grouped by user story. Setup and foundational work block every story; stories are delivered in P1 → P2 → P3 order unless their documented dependencies are otherwise satisfied.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with other marked tasks after stated dependencies.
- **[Story]**: US1, US2, or US3 for story phases only.
- Every task names its exact implementation or validation file path(s).

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm the existing baseline and prepare deterministic provider fixtures without adding dependencies or using real credentials.

- [x] T001 Confirm Node/npm toolchain, green baseline, existing build chunk warning, and no new runtime/test dependency in package.json; record any baseline drift in specs/003-perenual-enrichment/plan.md before proceeding.
- [x] T002 [P] Create synthetic species-list/details/care-guide fixtures covering pagination, nullable optional fields, empty guides, malformed responses, and benchmark variants in tests/fixtures/perenual.ts, with no real credential or authenticated URL.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Establish design primitives, backward-compatible records/repositories, pure provider mapping, and the sanitized native-fetch adapter shared by all stories.

**⚠️ CRITICAL**: No user story implementation can begin until this phase is complete and its tests pass.

- [x] T003 Add failing password-field and result-metadata tests in tests/design/TextField.test.tsx and tests/design/Combobox.test.tsx, including accessible labels, keyboard behavior, collision-free option IDs, and origin/duplicate metadata rendering.
- [x] T004 [P] Implement password masking and appropriate credential autocomplete semantics in src/design/atoms/TextField.tsx after T003 fails, without exposing saved credentials or breaking existing text/number behavior.
- [x] T005 [P] Implement optional origin/duplicate metadata rendering with stable option IDs in src/design/atoms/Combobox.tsx after T003 fails, preserving existing consumers and public exports through src/design/index.ts.
- [x] T006 Add failing backward-compatibility tests for old settings/species/cache rows, default-disabled enrichment, origin-aware bundled seeding/search, source-specific cache reads, and narrow settings updates in tests/contract/storage.test.ts.
- [x] T007 Extend settings record types/defaults in src/data/db.ts after T006 fails, explicitly implementing data-model.md §1 External Connection Preference.enrichmentApiKey, External Connection Preference.enrichmentEnabled, External Connection Preference.enrichmentStatus, and External Connection Preference.enrichmentStatusAt; do not change Dexie stores/indexes/version.
- [x] T008 Extend species/match/summary types in src/data/db.ts after T007, explicitly implementing data-model.md §2 Species and Perenual Match.catalogOrigin, Species and Perenual Match.baselineOrigin, Species and Perenual Match.perenual, PerenualMatch.state, PerenualMatch.selectedId, PerenualMatch.candidates, PerenualMatch.matchedBy, PerenualMatch.checkedAt, ExternalSpeciesSummary.id, ExternalSpeciesSummary.commonName, ExternalSpeciesSummary.scientificNames, and ExternalSpeciesSummary.otherNames.
- [x] T009 Extend cache/detail/guide payload types in src/data/db.ts after T008, explicitly implementing data-model.md §3 Perenual Enrichment Snapshot.externalSpeciesId, Perenual Enrichment Snapshot.sourceId, Perenual Enrichment Snapshot.sourceName, Perenual Enrichment Snapshot.sourceUrl, Perenual Enrichment Snapshot.fetchedAt, Perenual Enrichment Snapshot.payload.speciesDetails, Perenual Enrichment Snapshot.payload.careGuides, PerenualSpeciesDetails.externalId, PerenualSpeciesDetails.commonName, PerenualSpeciesDetails.scientificNames, PerenualSpeciesDetails.description, PerenualSpeciesDetails.family, PerenualSpeciesDetails.origin, PerenualSpeciesDetails.type, PerenualSpeciesDetails.cycle, PerenualSpeciesDetails.watering, PerenualSpeciesDetails.sunlight, PerenualSpeciesDetails.careLevel, PerenualSpeciesDetails.wateringIntervalDays, CareGuideSection.id, CareGuideSection.type, and CareGuideSection.description while retaining bundled payload compatibility.
- [x] T010 Implement origin-aware species queries, bundled-only seeding/search, narrow settings patches, source-specific cache read/upsert/delete, and identity-checked snapshot reads in src/data/repositories.ts after T007–T009, honoring data-model.md §1 External Connection Preference.enrichmentEnabled, §2 Species and Perenual Match.catalogOrigin, and §3 Perenual Enrichment Snapshot.externalSpeciesId without a database migration.
- [x] T011 Add failing pure mapping/matching tests using tests/fixtures/perenual.ts in tests/unit/perenual-mapping.test.ts for required/nullable fields, exact unique botanical matches, ambiguous/non-exact candidates, no-match results, duplicate detection, guide validation/pagination shapes, exact day intervals, and rejection of ranges/prose/other units.
- [x] T012 Implement pure response validation, normalized botanical matching, duplicate detection, detail/guide mapping, and benchmark extraction in src/services/perenual-mapping.ts after T011 fails, applying data-model.md §2 ExternalSpeciesSummary.id, ExternalSpeciesSummary.commonName, ExternalSpeciesSummary.scientificNames, and ExternalSpeciesSummary.otherNames and §3 PerenualSpeciesDetails.wateringIntervalDays plus CareGuideSection.id, CareGuideSection.type, and CareGuideSection.description; ignore images/HTML/raw responses and never log provider content.
- [x] T013 Add failing injected-fetch adapter tests in tests/contract/perenual-adapter.test.ts for exact routes/queries, page-1-only search, all guide pages, overall 10-second deadline, empty guides, malformed/non-JSON responses, status mapping, no retries/storage interaction, and sanitization of credential/URL/body/original errors.
- [x] T014 Implement validateCredential, searchSpecies, getSpeciesDetails, and getCareGuides in src/services/perenual.ts after T012–T013 fail, using fixed HTTPS routes, injected fetch, one overall AbortController deadline per public operation, runtime validation through src/services/perenual-mapping.ts, and the sanitized error/source attribution contract in specs/003-perenual-enrichment/contracts/perenual-adapter.md.

**Checkpoint**: Design, storage, mapper, and adapter suites pass; old data remains valid; no real credential or new dependency exists. Story work may begin.

---

## Phase 3: User Story 1 - View richer care guidance (Priority: P1) 🎯 MVP

**Goal**: Let a user validate/enable a personal Perenual credential and view attributed species details and care guides alongside bundled advice, with persisted exact/user-selected species matching and no existing-schedule mutation.

**Independent Test**: Enable a valid test configuration, open a known matched plant, resolve an ambiguous plant through candidate selection, and verify details/guides/attribution/cache plus deeply unchanged activities without relying on US2 refresh/failure handling or US3 discovery.

### Tests for User Story 1 ⚠️ WRITE FIRST

- [x] T015 [P] [US1] Add failing connection, exact-match, ambiguous/no-match, candidate-selection persistence, source-specific snapshot, cache-hit/single-flight, empty-guide, schedule-immutability, and structured-diagnostic contract tests in tests/contract/enrichment.test.ts using synthetic fixtures and a non-secret runtime sentinel; assert one terminal event per provider-I/O/persistent-mutation operation with operation, outcome, timestamp, safe identity/code, and nextAction, with no sensitive fields.
- [x] T016 [P] [US1] Add failing Settings tests in tests/component/settings-enrichment.test.tsx for masked entry, validate-before-save, failed first/replacement validation, enable/disable, independent key removal, visible safe states, and notification/enrichment coexistence.
- [x] T017 [P] [US1] Add failing plant-detail tests in tests/component/plant-detail-info.test.tsx for separate bundled/Perenual content, details/guide plain-text rendering, source URL/timestamp, ambiguous candidate selection, no-match/empty-guide states, and no raw error logging.

### Implementation for User Story 1

- [x] T018 [US1] Implement connect/disable/remove credential operations and validate-before-replacement behavior in src/services/enrichment.ts and src/data/repositories.ts after T015–T016 fail, honoring data-model.md §1 External Connection Preference.enrichmentApiKey, External Connection Preference.enrichmentEnabled, External Connection Preference.enrichmentStatus, and External Connection Preference.enrichmentStatusAt while preserving cached content and unrelated settings. Emit one contract-compliant terminal event for each connect, validation failure, disable, and credential-removal operation, including safe nextAction and no credential/settings object.
- [x] T019 [US1] Implement persisted botanical match resolution, candidate/no-match caching, explicit match retry, candidate-only user selection, and transactional Perenual-only cache invalidation on match change in src/services/enrichment.ts and src/data/repositories.ts after T015/T017 fail, applying data-model.md §2 PerenualMatch.state, PerenualMatch.selectedId, PerenualMatch.candidates, PerenualMatch.matchedBy, and PerenualMatch.checkedAt without changing bundled identity/baseline. Emit one structured match/selectMatch terminal event per underlying lookup or mutation, with safe species identity, outcome, timestamp, and nextAction.
- [x] T020 [US1] Implement source-specific ensure-snapshot retrieval with match gating, details+all-guides validation, one atomic cache put, empty-guide support, and match/snapshot single-flight keys in src/services/enrichment.ts and src/data/repositories.ts after T015/T017 fail, applying data-model.md §3 Perenual Enrichment Snapshot.externalSpeciesId, Perenual Enrichment Snapshot.sourceId, Perenual Enrichment Snapshot.sourceName, Perenual Enrichment Snapshot.sourceUrl, Perenual Enrichment Snapshot.fetchedAt, Perenual Enrichment Snapshot.payload.speciesDetails, and Perenual Enrichment Snapshot.payload.careGuides while never updating plants. Emit ensureSnapshot terminal events once per underlying provider operation, deduplicated across single-flight callers and sanitized per specs/003-perenual-enrichment/contracts/enrichment-service.md.
- [x] T021 [US1] Build masked credential validate/enable/replace/disable/remove controls and visible safe connection states in src/components/settings/SettingsScreen.tsx after T016 fails, using src/design/atoms/TextField.tsx and narrow settings updates; never render the saved key or remove cached content.
- [x] T022 [P] [US1] Create the accessible candidate picker in src/components/plant-detail/SpeciesMatchPicker.tsx after T017/T019, listing data-model.md §2 ExternalSpeciesSummary.commonName and ExternalSpeciesSummary.scientificNames from PerenualMatch.candidates and allowing only a persisted candidate selection.
- [x] T023 [US1] Integrate bundled and Perenual sections, candidate selection, source-specific cache reads, initial retrieval, attribution/timestamps, plain-text details/guides, and no-match/empty-guide states in src/components/plant-detail/InfoSection.tsx after T017–T020/T022, honoring data-model.md §3 PerenualSpeciesDetails and CareGuideSection fields without newest-across-sources selection or raw error logs.
- [x] T024 [US1] Run the US1 independent acceptance scenarios and three-trial SC-001 timing protocol in specs/003-perenual-enrichment/quickstart.md, verify the 150 ms bundled-search debounce/zero-disabled-request regression in tests/component/add-plant.test.tsx, and verify all tests in tests/contract/enrichment.test.ts, tests/component/settings-enrichment.test.tsx, and tests/component/plant-detail-info.test.tsx pass with existing schedules deeply unchanged before marking US1 complete.

**Checkpoint**: US1 is independently usable and demonstrable as the MVP; US2/US3 are not required for this checkpoint.

---

## Phase 4: User Story 2 - Keep advice available offline and during failures (Priority: P2)

**Goal**: Preserve cached external guidance and local plant management through offline, credential, quota, service, timeout, and malformed-response conditions, with explicit refresh and no automatic retry loop.

**Independent Test**: Seed a successful snapshot, then run offline and every simulated failure/refresh case; verify original attribution/timestamp/content and unchanged plant schedules, plus visible terminal states for never-cached plants.

### Tests for User Story 2 ⚠️ WRITE FIRST

- [x] T025 [P] [US2] Add failing offline/disabled/keyless cache-read tests, invalid/forbidden/quota global-block tests, timeout/network/service/invalid-response tests, explicit retry/refresh tests, last-good-cache assertions, structured terminal-event count/nextAction/sensitive-data/deduplication checks, and 20-opening/no-request checks in tests/contract/enrichment.test.ts.
- [x] T026 [P] [US2] Add failing cached-offline, never-cached failure, terminal loading resolution, Refresh/Retry, blocked reconnect, original timestamp, and sanitized diagnostic tests in tests/component/plant-detail-info.test.tsx and tests/component/settings-enrichment.test.tsx.

### Implementation for User Story 2

- [x] T027 [US2] Implement enabled/credential/online/global-block request gates and persistent invalid/forbidden/quota outcomes with explicit reconnect/retry clearing in src/services/enrichment.ts and src/data/repositories.ts after T025–T026 fail, honoring data-model.md §1 External Connection Preference.enrichmentEnabled, External Connection Preference.enrichmentStatus, and External Connection Preference.enrichmentStatusAt while leaving cache reads ungated. Route each blocked/invalid/forbidden/quota provider operation to one sanitized terminal diagnostic event with an actionable nextAction; cache-only/blocked reads produce no event spam.
- [x] T028 [US2] Implement explicit content-only refresh with one validated atomic replacement and preservation of the previous Perenual snapshot on every failure in src/services/enrichment.ts after T025 fails, honoring data-model.md §3 Perenual Enrichment Snapshot.externalSpeciesId and Perenual Enrichment Snapshot.fetchedAt; keep match retry separate and perform no plant updates or automatic retries. Emit exactly one sanitized refreshSnapshot success/failure event per underlying refresh, including safe species identity and nextAction.
- [x] T029 [US2] Implement offline/cached/disabled/keyless rendering, specific invalid/forbidden/quota/timeout/network/service/invalid-response messages, terminal loading outcomes, and explicit Refresh/Retry/reconnect controls in src/components/plant-detail/InfoSection.tsx and src/components/settings/SettingsScreen.tsx after T026–T028 fail, with no raw provider error or authenticated URL logging.
- [x] T030 [US2] Run the US2 offline/failure scenarios in specs/003-perenual-enrichment/quickstart.md and verify tests/contract/enrichment.test.ts plus the two component suites remain green, including last-good content/timestamps, blocked-request suppression, and unchanged existing schedules.

**Checkpoint**: US2 is independently verifiable from seeded cache state and all failure paths are visible, safe, and non-destructive.

---

## Phase 5: User Story 3 - Discover species beyond the bundled catalog (Priority: P3)

**Goal**: Search external species, identify bundled duplicates, preview details/guides, confirm an exact-provider or generic watering-only starting plan, add/export/import external-only plants, and manually add missing activities without losing identity or changing existing schedules/history.

**Independent Test**: With external access configured, find an external-only species, inspect its preview, edit/confirm the 14-day generic watering-only plan (and separately validate an exact provider interval), save it, manually add one missing activity with an explicit interval, and round-trip backup v2 while retaining v1 compatibility and all pre-existing activities/history.

### Tests for User Story 3 ⚠️ WRITE FIRST

- [ ] T031 [P] [US3] Add failing external search/duplicate/preview/plan/transactional-add tests in tests/unit/perenual-mapping.test.ts and tests/contract/enrichment.test.ts, covering exact-provider and generic-14 watering, no other default activities, rollback, retained external identity, structured search/preview/addExternalPlant terminal events with safe nextAction and no search/personal data, and deep equality of pre-existing plant activities.
- [ ] T032 [P] [US3] Add failing combined bundled/external search, origin/duplicate labels, preview, editable plan, save/navigation, external failure, and bundled/species-unknown fallback component tests in tests/component/add-plant.test.tsx; add failing manual-missing-activity tests in tests/component/plan-section.test.tsx for explicit interval, current-date anchoring, duplicate prevention, preservation of existing activities/history, and one sanitized addActivity terminal event with no personal plant data.
- [ ] T033 [P] [US3] Add failing backup v2 allowlist/reference/round-trip/rollback tests and v1 import compatibility tests in tests/contract/export.test.ts, proving referenced-only external species, unchanged schedules, settings retention, atomic cache clearing, one sanitized terminal importBackup event with safe nextAction, and zero credential/authenticated-URL occurrence.

### Implementation for User Story 3

- [ ] T034 [US3] Implement first-page external search and duplicate annotation using retained provider ID then normalized botanical identity in src/services/enrichment.ts and src/services/perenual-mapping.ts after T031–T032 fail, applying data-model.md §2 ExternalSpeciesSummary.id, ExternalSpeciesSummary.commonName, ExternalSpeciesSummary.scientificNames, and ExternalSpeciesSummary.otherNames and Species and Perenual Match.catalogOrigin without transmitting plant records. Emit one sanitized terminal search event per underlying provider search with outcome/timestamp/nextAction and no query text.
- [ ] T035 [US3] Implement external details/guides preview and starting-plan proposal in src/services/enrichment.ts and src/services/perenual-mapping.ts after T031–T032 fail, explicitly applying data-model.md §3 PerenualSpeciesDetails.wateringIntervalDays and §4 Starting Care Plan Proposal.externalId, Starting Care Plan Proposal.wateringIntervalDays, Starting Care Plan Proposal.origin, and Starting Care Plan Proposal.activities; reject ranges/prose as intervals and require valid details while allowing empty guides. Emit one sanitized terminal preview event per underlying provider preview with safe externalSpeciesId and nextAction.
- [ ] T036 [US3] Implement transactional external species + new plant + optional preview snapshot creation in src/data/repositories.ts after T031 fails, applying data-model.md §2 Species and Perenual Match.catalogOrigin, Species and Perenual Match.baselineOrigin, PerenualMatch.selectedId, PerenualMatch.matchedBy, and PerenualMatch.checkedAt, §3 Perenual Enrichment Snapshot.externalSpeciesId, and §4 Starting Care Plan Proposal.wateringIntervalDays and Starting Care Plan Proposal.activities; use existing createCarePlan and never update an existing plant. Emit one sanitized terminal addExternalPlant event after transaction success/failure with safe species identity, outcome, timestamp, and nextAction.
- [ ] T037 [US3] Integrate collision-free bundled/external options, external availability/status, and origin/duplicate labels in src/components/add-plant/SpeciesSearch.tsx after T032/T034 fail, using data-model.md §2 ExternalSpeciesSummary.commonName and ExternalSpeciesSummary.scientificNames and the extended src/design/atoms/Combobox.tsx while preserving bundled-only fallback.
- [ ] T038 [US3] Implement external preview, source-labeled plan review, editable watering interval, validated confirmation, and save/navigation in src/components/add-plant/AddPlantScreen.tsx and src/components/add-plant/AddPlantForm.tsx after T031/T032/T035/T036 fail, honoring data-model.md §4 Starting Care Plan Proposal.externalId, Starting Care Plan Proposal.wateringIntervalDays, Starting Care Plan Proposal.origin, and Starting Care Plan Proposal.activities and retaining local unknown-species fallback.
- [ ] T039 [US3] Implement backup v2 export, full pre-mutation validation, dual v1/v2 import, referenced-external-species restoration, external-set replacement, and atomic species/plants/logs/cache transaction in src/data/export.ts after T033 fails, explicitly applying data-model.md §5 Backup Document v2.version, Backup Document v2.externalSpecies, BackupExternalSpecies.id, BackupExternalSpecies.commonName, BackupExternalSpecies.botanicalName, BackupExternalSpecies.aliases, BackupExternalSpecies.careBaseline, BackupExternalSpecies.baselineOrigin, BackupExternalSpecies.sourceNote, BackupExternalSpecies.catalogOrigin, and BackupExternalSpecies.selectedPerenualId while excluding settings/candidates/snapshots/credentials and retaining existing next-due/log-collision rules. Emit one sanitized terminal importBackup event on validation/transaction success or failure with outcome/timestamp/nextAction and no backup contents.
- [ ] T040 [US3] Implement manual addition of a user-selected missing fertilizing/repotting/humidity activity in src/components/plant-detail/AdjustPlanControl.tsx using existing adjustActivity with a current-date anchor and narrow plantsRepository.update in src/data/repositories.ts after T032 fails; require an explicit valid interval, preserve every existing activity/history entry, add no activity by default, and emit one sanitized terminal addActivity event with safe species identity/outcome/timestamp/nextAction.
- [ ] T041 [US3] Run the US3 discovery/add/manual-activity/import scenarios and 10-case SC-006 timing protocol in specs/003-perenual-enrichment/quickstart.md and verify tests/component/add-plant.test.tsx, tests/component/plan-section.test.tsx, tests/contract/enrichment.test.ts, and tests/contract/export.test.ts pass, including rollback, v1 compatibility, external identity, manual addition without default activities, and unchanged existing schedules.

**Checkpoint**: US3 is independently functional and portable; all three stories now satisfy their independent test criteria.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Document setup/limits, verify caching/security boundaries, run the full regression gates, and perform the opt-in live provider validation without exposing the user's key.

- [ ] T042 [P] Document optional Perenual setup, personal-key warning, species/guide-only scope, offline/cache behavior, quota/eligibility limitations, and backup v2 compatibility in README.md without credentials or authenticated URLs.
- [ ] T043 [P] Verify and assert that vite.config.ts service-worker configuration has no authenticated Perenual runtime caching and that tests/contract/perenual-adapter.test.ts proves no storage/service-worker interaction or raw credential leakage.
- [ ] T044 Run all automated validation in specs/003-perenual-enrichment/quickstart.md using package.json scripts (full tests, typecheck, lint, build) and record results/new warnings or the absence thereof in specs/003-perenual-enrichment/quickstart.md without marking completion if any check fails.
- [ ] T045 Perform the opt-in live provider gate in specs/003-perenual-enrichment/quickstart.md by entering the real key only in src/components/settings/SettingsScreen.tsx UI; verify eligible species/details/guides, authenticated browser access, and safe invalid-key behavior, keeping the feature disabled/unreleased and documenting the safe blocker in specs/003-perenual-enrichment/quickstart.md if the provider/account fails.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies; T001 and T002 may run together.
- **Foundational (Phase 2)**: Depends on Setup; blocks all user stories. T003 precedes parallel T004/T005. T006 precedes sequential same-file T007–T010. T011 precedes T012; T013 and T012 precede T014.
- **US1 (Phase 3)**: Depends on Foundational; no other story dependency.
- **US2 (Phase 4)**: Tests may start after Foundational using seeded snapshots; production completion depends on US1's source-specific cache/UI integration.
- **US3 (Phase 5)**: Tests may start after Foundational; production completion depends on US1 connection/match/cache services and is recommended after US2 failure gates.
- **Polish (Phase 6)**: Depends on all desired story checkpoints; T044 follows T042/T043, and T045 follows T044.

### Within Each Story

- Write all story tests and observe intended failures before implementation.
- Pure mapping/model contracts precede services; repositories/services precede UI integration.
- Same-file tasks are sequential even when their conceptual areas differ.
- Do not mark a story complete while its validation task or any existing test is failing.

### Parallel Opportunities

- **Foundation**: T002 with T001; T004/T005 after T003; independent test authoring T011/T013 after their fixture dependencies.
- **US1**: T015/T016/T017 together; T021 Settings UI and T022 candidate picker can proceed in parallel once their service contracts are available.
- **US2**: T025/T026 together; same-file service work T027/T028 remains sequential.
- **US3**: T031/T032/T033 together; T037/T038 can proceed in parallel after T034–T036; T039 backup implementation can run in parallel with UI integration after T036.
- **Polish**: T042/T043 in parallel after the desired stories.

---

## Parallel Example: User Story 1

```text
Task: "T015 — service and cache contract tests in tests/contract/enrichment.test.ts"
Task: "T016 — credential lifecycle tests in tests/component/settings-enrichment.test.tsx"
Task: "T017 — detail and match-picker tests in tests/component/plant-detail-info.test.tsx"
```

## Parallel Example: User Story 2

```text
Task: "T025 — offline/failure/refresh contract tests in tests/contract/enrichment.test.ts"
Task: "T026 — visible offline/failure controls tests in tests/component/plant-detail-info.test.tsx and tests/component/settings-enrichment.test.tsx"
```

## Parallel Example: User Story 3

```text
Task: "T031 — discovery/plan service tests in tests/unit/perenual-mapping.test.ts and tests/contract/enrichment.test.ts"
Task: "T032 — add-plant journey tests in tests/component/add-plant.test.tsx"
Task: "T033 — backup v1/v2 contract tests in tests/contract/export.test.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Setup and Foundational checkpoints.
2. Complete US1 test-first tasks and T024 independent validation.
3. Stop and demonstrate credential setup, exact/ambiguous matching, attributed species details/guides, cache hits, and unchanged existing schedules.
4. Treat live provider availability as gated until the relevant T045 smoke check passes; do not claim live verification from synthetic tests.

### Incremental Delivery

1. **US1 MVP**: Richer matched-plant guidance.
2. **US2 resilience**: Offline/last-good cache, explicit refresh, safe global failure blocking.
3. **US3 coverage**: External-only discovery/add and backup v2 portability.
4. **Polish/release**: Documentation, security/cache boundary checks, full regressions, then opt-in live validation.

---

## Notes

- [P] tasks require different files and satisfied dependencies; same-file work is deliberately sequential.
- Every story has an independent test criterion and a final validation task.
- Data-model field citations in implementing tasks are normative; do not weaken or duplicate them with contradictory local rules.
- No task requires a real credential in source, fixtures, commands, logs, documentation, or committed output.
- FAQ integration remains out of scope; no guessed FAQ route or webpage scraping task exists.
