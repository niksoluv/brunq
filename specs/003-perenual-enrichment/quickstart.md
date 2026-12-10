# Quickstart: Run and Validate Perenual Enrichment

**Feature**: `003-perenual-enrichment` | **Date**: 2026-12-10

Reads: [spec.md](spec.md) · [plan.md](plan.md) · [data-model.md](data-model.md) · [contracts](contracts/perenual-adapter.md)

## Prerequisites

- Node.js ≥ 20 LTS and npm ≥ 10.
- A current browser with DevTools for offline/cache checks.
- For the final live smoke test only: your personal Perenual API key from the developer dashboard. Never paste it into chat, commands, source files, tests, tickets, or committed output.
- Automated tests use synthetic responses and need no account, network, or credential.

## Setup and automated checks

```bash
npm install
npm test
npm run typecheck
npm run lint
npm run build
npm run dev
```

The pre-feature baseline is 27 test files / 146 passing tests, successful typecheck/lint/build, and an existing production chunk-size warning. New failures or warnings introduced by this feature block completion.

The automated suites must prove the [adapter](contracts/perenual-adapter.md), [service/UI](contracts/enrichment-service.md), and [storage/export](contracts/storage-export.md) contracts before the live smoke test. Do not intentionally exhaust a real quota; simulate quota responses in tests.

## Acceptance measurement protocol

- **SC-001**: Run three fresh synthetic UI trials with a known unambiguous matched species. Start timing when the user begins credential entry in Settings and stop when attributed species details and care guides are visible on the plant detail. Each trial must complete within 180 seconds. Reset to the same disabled/unconfigured starting state between trials.
- **SC-006**: Use a predefined set of 10 external-only successful-match cases with valid details, including exact-interval and generic-plan examples and empty/non-empty guide examples. Start timing when the user submits external search and stop when the plant is saved with its confirmed starting plan. At least 9 of 10 trials must complete within 180 seconds.
- Record only trial ID, duration in seconds, pass/fail, and safe failure category in the validation results. Never record credentials, request URLs, or personal plant names/locations.
- Bundled-search regression: retain the existing 150 ms debounce and verify zero external requests while enrichment is disabled.
- Structured diagnostics: every provider-I/O or persistent-mutation operation must emit one terminal event with operation, outcome, timestamp, safe identity/code where applicable, and next action. Single-flight callers must not duplicate the event; sensitive sentinels must never appear.

## 1. Opt-in and credential safety (US1 / FR-001–005, FR-019)

1. With a fresh browser profile, open Settings. Expect enrichment **disabled/unconfigured** and no Perenual request while navigating plants.
2. Enter an intentionally invalid value in the masked credential field and validate. Expect a specific safe failure, no saved replacement, and usable bundled data. Do not record the value in test output.
3. Enter your real key directly in the app and validate/enable. Expect a connected state; reload and confirm the credential is not displayed, but the connection preference persists.
4. Toggle notifications and verify the enrichment configuration remains intact.
5. Export a backup and inspect the JSON. Expect backup version 2, no settings/credential/connection fields, and no cached Perenual snapshots.
6. Disable enrichment: cached content remains readable and no external requests occur. Remove the key separately: caches still remain, and the app returns to unconfigured/disabled.

## 2. Existing plant: species details + care guides (US1 / FR-006–012)

1. Select a bundled species with an eligible, unambiguous Perenual match under your account. Open its plant detail.
2. Expect species details and care-guide sections attributed to **Perenual**, with public source URL and retrieval timestamp, separately from bundled advice.
3. Record the plant's activities before and after enrichment; they must be identical.
4. Reopen the plant 20 times without Refresh. Expect cached content each time and no additional provider request after initial retrieval.
5. For a species with no guide, expect available species details plus a specific no-guide message rather than an indefinite loading state.
6. For ambiguous candidates, verify that no details/guides load until you select a candidate; reload and verify the choice is remembered. For no match, bundled advice remains and repeated views do not repeat the lookup.

Ambiguity/no-match and provider fault cases are deterministic component/contract scenarios; a live account need not supply every case.

## 3. Offline and failed refresh (US2 / FR-008–012)

1. After successful enrichment, use DevTools Offline and reopen the plant. Expect cached details/guides with the original retrieval timestamp and working bundled advice/tasks.
2. Attempt Refresh offline. Expect a visible offline outcome and unchanged cached content/timestamp.
3. Simulate invalid credential, forbidden/plan restriction, quota, timeout, network failure, service failure, malformed response, and partial invalid data in automated tests. Each must have a distinct visible state; the last successful snapshot and existing schedules must remain unchanged.
4. After invalid/forbidden/quota outcomes, verify automatic plant views make no more external calls until explicit reconnect/retry.

## 4. Discover and add an external-only species (US3 / FR-013–018)

1. Search with enrichment unavailable: bundled search and species-unknown local add still work.
2. Enable enrichment and search by common/botanical name. Expect external results labeled by origin and likely bundled duplicates identified.
3. Select an external-only result. Inspect validated species details and available guide sections before Save.
4. If no exact structured day interval exists, expect **generic watering every 14 days only**, with no other default activities. Edit the interval to another valid value and save.
5. If an exact provider day interval exists, expect it to be labeled Perenual-supplied and still require confirmation.
6. Verify the new plant appears with its external species identity and confirmed schedule. Confirm that no existing plant schedule changed.
7. On the saved plant, manually add a missing fertilizing, repotting, or humidity activity with an explicit valid interval. Expect the new activity to anchor at the current date, existing activities/history to remain unchanged, no duplicate activity to be allowed, and one sanitized `addActivity` terminal event.
8. Export/import into a fresh browser profile. The external-only plant and species identity survive; the credential and cached provider content do not. The imported schedule remains intact offline.

## 5. Opt-in live provider gate

Run only after all automated checks pass:

1. From the actual app origin, connect with your own key and load an eligible species. This validates authenticated browser access, species search/details, care-guide entitlement, and JSON response compatibility.
2. Verify an incorrect credential is reported without exposing the key. Observe actual provider status behavior without logging request URLs.
3. If the account cannot access species details or care guides, or the browser blocks authenticated calls, stop release and record the safe outcome. Do not add a proxy, scrape webpages, or silently omit care guides.
4. Any response/status mismatch becomes a failing synthetic contract test before adapter code changes.

## Definition of done

- All three spec user stories and their acceptance scenarios pass, with FAQ integration remaining explicitly out of scope.
- All automated tests, typecheck, and lint pass; production build completes without new warnings.
- Live species/details/guide smoke passes or the feature remains disabled/unreleased with the limitation reported.
- No credential or authenticated URL appears in artifacts, exports, logs, errors, attribution, fixtures, or committed test output.
- Offline/bundled behavior, existing backups, current plants, schedules, and history remain intact.

## Automation validation record (T044, 2026-12-10)

Run from a clean tree at the phase-6 checkpoint (US1+US2+US3 committed; the
phase-6 NIT fixes and README documentation in the working tree):

- `npm run test` (run 1 and run 2, identical): **30 test files / 335 tests, 0 failed** — the 27-file pre-feature baseline (27 test files / 146 tests) plus all feature-003 suites (adapter, storage, mapping, enrichment contract, export/backup v2, settings/detail/add-plant/plan components).
- `npm run typecheck`: passes, no output (tsc --noEmit, strict).
- `npm run lint`: passes, no output (ESLint, project-wide).
- `npm run build` (`vite build`): passes — `✓ built in 3.87s`; the ONLY warning is the pre-existing chunk-size warning (`Some chunks are larger than 500 kB after minification`, main bundle ≈ 694 kB). **No new warnings were introduced by this feature.**
- Service-worker check (T043): `vite.config.ts` configures only `workbox.globPatterns` for static app assets and no `runtimeCaching`; the built `dist/sw.js` contains 0 occurrences of `perenual`, `runtimeCaching`, or `key=`, and registers exactly one route (the navigation fallback to `index.html`) — no authenticated Perenual runtime caching exists. The source-level boundary is pinned by `tests/contract/perenual-adapter.test.ts` (transport-boundary block: no storage, service-worker, or runtime-cache use with fetch always injected; sanitized-failure block: credential, URL, and body never leave the boundary) — 28/28 green, no gaps found, no extension needed.
- Pending: task **T045** (the opt-in live provider gate) is still open and is NOT part of the automated phase — it requires the user to enter their personal API key in the running app's Settings UI. Until it passes, the feature's live-provider access is treated as unverified.
