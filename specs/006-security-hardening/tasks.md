---
description: "Task list for 006-security-hardening"
---

# Tasks: Security Hardening

**Input**: `specs/006-security-hardening/spec.md` and `plan.md`  
**Rules**: Every GREEN production task is preceded by its RED test task and an observed intended failure. No commit is requested.

**PAUSED 2026-12-11 at user request to conserve credits.** Resume at T014. T013 is an observed RED step: 6 provider tests currently fail (2 adapter + 4 mapping), with 86 passing in those files. Do not claim the full suite is green until T014 and the remaining tasks are implemented. Completed focused fixes through T012 were verified individually; no commit was created.

## Phase 1 — Governance and baseline

- [x] T001 Create spec.md, plan.md, tasks.md and run the unchanged baseline: `npm test` (40 files/463 tests), `npm run typecheck`, `npm run lint`, `npm run build`. All pass. `npm audit` is RED with 9 dev/build findings (6 moderate, 1 high, 2 critical); production-only audit has 0 findings. Existing bundle-size/DOM/test-console warnings are out of scope.

## Phase 2 — Maintained development/build toolchain

- [x] T002 Using the T001 audit as RED, changed package.json to Vitest `^4.1.12` and regenerated package-lock.json with npm 10.9.4 (npm 10.7 hit an Arborist `edgesOut` error; no peer bypass or lockfile deletion). All 463 tests, typecheck, lint, and build pass without runner migrations.
- [x] T003 Vitest removed the critical/high findings; three Workbox glob/minimatch moderate findings remained. Added only a workbox-build-scoped glob 14.0.9 override, resolving minimatch 11.0.12. Dependency tree and PWA build pass; full `npm audit` now reports 0 vulnerabilities.

## Phase 3 — US3: resilient navigation

- [x] T004 RED: tests/unit/router.test.ts adds malformed `%`/UTF-8 hashes, valid encoded IDs, all static routes, and unknown fallback. Observed 3 intended URIError failures; the other 9 cases pass.
- [x] T005 GREEN: src/router.ts catches only plant-ID decode failures and returns overview without logging the raw hash. All 12 router tests pass.

## Phase 4 — US1: safe backups and US4: note limit

- [x] T006 RED: tests/contract/export.test.ts now covers impossible dates, duplicate IDs, activity invariants, safe/overflow-safe custom intervals (including accepted 730/731/5000), field/collection limits, unsafe external IDs, fixed errors, pre-parse size limits, and no-mutation diagnostics. Observed 13 intended failures; 24 existing/compatible cases pass.
- [x] T007 GREEN: src/data/export.ts now enforces documented byte/field/collection limits, real-calendar and guarded due-date validation, plant/log uniqueness, activity invariants, safe external IDs, and fixed errors. Provider-prefixed malformed identities cannot silently degrade. All 37 export tests and typecheck pass.
- [x] T008 RED: tests/component/settings-backup.test.tsx adds pre-read/no-mutation and sentinel-log assertions plus an exact-limit compatibility case. After adapting to jsdom's missing File.text, observed the intended oversized-read and raw-log failures; the valid boundary case passes.
- [x] T009 GREEN: SettingsScreen rejects >10 MiB files before text(), uses fixed backup read/import/export log signals, and retains visible errors/confirmations. All 3 Settings backup tests and typecheck pass.
- [x] T010 RED: history-section.test.tsx requires maxlength=500 during normal editing; observed the attribute missing while the other 5 tests passed.
- [x] T011 GREEN: HistorySection now supplies maxLength 500; all 6 history tests pass.

## Phase 5 — US2: bounded provider processing

- [x] T012 All five provider Response helpers now expose both json() and serialized text(). With production unchanged, the five affected suites pass (144 tests), separating test-seam migration from security failures.
- [x] T013 RED: adapter/mapping tests now cover no-store/no-redirect/no-credentials/no-referrer, unsafe IDs without requests, safe IDs/counts, coherent pagination, and result/name limits. Observed 6 intended failures (2 adapter + 4 mapping); 86 tests in those files pass. Production implementation is deliberately pending at T014.
- [ ] T014 GREEN: apply request options and safe-ID/coherent-pagination/mapping limits in src/services/perenual.ts and src/services/perenual-mapping.ts. Run T013 green.
- [ ] T015 RED: add adapter cases for chunked valid JSON, split multi-byte UTF-8, exactly 512 KiB, one byte over, reader cancellation/release, bounded text fallback, malformed JSON, and abort during body read. Current unrestricted/success behavior must fail the new expectations.
- [ ] T016 GREEN: implement bounded streaming/text JSON reading in src/services/perenual.ts with sanitized invalidResponse/timeout behavior and no raw body/URL/error leakage. Add only necessary test encoder/decoder polyfills. Run T015 green.
- [ ] T017 RED: add guide tests for 21/MAX_SAFE pages stopping after one request, changing lastPage, requested-page mismatch, 200 sections accepted, 201 rejected immediately, and large-page append without spread failure. Observe failures.
- [ ] T018 GREEN: enforce 20-page/200-aggregate-section caps and stable pagination in src/services/perenual.ts; append with iteration. Run T017 green.

## Phase 6 — US3: storage integrity

- [ ] T019 RED: extend tests/contract/storage.test.ts for Promise.all completions from one stale snapshot, deleted-plant completion, and a stale activity missing from the current row. Require both valid updates/logs and no orphan/missing-activity log. Observe failures.
- [ ] T020 GREEN: move current-row read/find/derive/update-count/log insertion into the existing transaction in src/data/repositories.ts, preserving the public caller shape. Run T019 green.
- [ ] T021 RED: add a deterministic export transaction/concurrent-mutation test in tests/contract/export.test.ts; if fake-indexeddb cannot support a stable race, retain a transaction-participation assertion and record that limitation. Observe failure on the current export.
- [ ] T022 GREEN: wrap the full plants/logs/species read sequence in one Dexie R transaction in src/data/export.ts without changing backup contents. Run T021 green.

## Phase 7 — US4: diagnostic privacy and documentation

- [ ] T023 RED: update tests/design/Layout.test.tsx so the thrown sentinel is absent from fallback UI and the boundary's own fixed log has no raw error argument, accounting separately for React development logs. Observe failures.
- [ ] T024 GREEN: remove raw error.message from the fallback UI and log only a fixed first-party signal in src/design/organisms/ErrorBoundary.tsx; keep the generic banner/reload action. Run T023 green.
- [ ] T025 Correct README query-key/DevTools, no-store, IndexedDB, and cached-image/offline-request statements. Run focused tests, full `npm test`, typecheck, lint, build, dependency tree, and full audit. Inspect generated service worker for no provider runtime cache and review git diff. Do not claim live-provider verification or commit.
