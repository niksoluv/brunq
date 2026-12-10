# Implementation Plan: Perenual Plant Enrichment

**Branch**: `003-perenual-enrichment` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/003-perenual-enrichment/spec.md`

## Summary

Add opt-in Perenual enrichment through a small native-fetch adapter: validate a user-supplied personal credential, match bundled species with persisted user resolution for ambiguity, retrieve species details and care guides, and cache the last successful attributed snapshot separately from bundled advice. Extend add-plant search with external species discovery and an explicit starting-plan review; external-only species retain their provider identity and default to editable 14-day watering only when an exact numeric interval is unavailable. Existing plant schedules remain immutable under enrichment, and all external failures leave local plant management usable. FAQ integration is explicitly out of scope.

## Technical Context

**Language/Version**: TypeScript 5.7 (strict), React 18.3.1, Vite 6, Node.js ≥ 20 — existing toolchain, unchanged.

**Primary Dependencies**:

| Dependency | Problem it solves |
|---|---|
| Existing enrichment service boundary | Keeps provider integration outside React views and preserves the bundled adapter as an independent fallback. |
| Native browser `fetch` and `AbortController` | Provider requests and a deterministic 10-second timeout without adding an HTTP dependency. |
| Dexie 4 / `dexie-react-hooks` | Local credential/settings persistence, confirmed species matches, external-only species records, attributed snapshot caching, and reactive UI. |
| Material UI through `src/design/` | Accessible credential entry, candidate selection, external search, status messages, and plan review through the established public design surface. |

No new runtime or test dependency is planned.

**Storage**: Existing IndexedDB database via Dexie. Extend settings, species, and care-information records documented in `data-model.md` with backward-compatible optional fields; no new stores, indexes, or database-version bump. Never export the personal credential or cached provider responses. Backup format v2 includes only external-only species definitions referenced by exported plants, and import continues to accept v1.

**Testing**: Vitest 2, Testing Library, jsdom, fake-indexeddb, and existing Playwright smoke tooling. Tests are written and observed failing before each implementation unit. Live Perenual calls are manual opt-in validation only, never part of the normal test suite. Baseline: 27 test files / 146 tests, typecheck, lint, and build passing; build has an existing chunk-size warning.

**Target Platform**: Existing installable browser PWA on current desktop and mobile browsers; no backend or shared credential service.

**Provider Validation**: Personal-plan access to eligible species details and care guides, authenticated CORS behavior, invalid-credential response, and quota signaling require an opt-in live smoke test before release. Species and care-guide routes and example response shapes are documented; FAQ integration is excluded because no FAQ API is documented.

**Performance Goals**: Cached reopening performs zero external requests; 20 consecutive openings cause at most the initial retrieval unless explicitly refreshed. Local bundled search retains its existing 150 ms debounce and performs zero external requests when enrichment is disabled. External operations show pending state and terminate with a visible outcome after a 10-second timeout. Connection-plus-enrichment and external-species-add journeys meet the specification's 3-minute user-completion targets and the measurement protocol in quickstart.md.

**Constraints**: Explicit opt-in before requests; no requests when disabled, credential-less, or known offline; credential excluded from source, fixtures, exports, logs, errors, and attribution; only species search terms/identifiers leave the device; no automatic retries or background refreshes; failed refreshes never replace last good cache; no existing schedule mutation; provider quota and eligibility limits respected; provider content rendered as plain text; no authenticated runtime service-worker caching.

**Scale/Scope**: One personal user/device, 50 bundled species plus user-selected external-only species, provider-paginated search limited to the first result page per query, one cached snapshot per species/source. Species details and care guides only; no FAQs, photo identification, pest/disease, hardiness maps, remote images, translation, proxy, or multi-user credential management.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Spec-Driven | Specification 003 is complete with recorded clarifications and explicit FAQ exclusion; this plan and design artifacts precede tasks and production code. | ✅ PASS |
| II. Test-First | Research R8 and planned task ordering require failing parser/adapter/repository/export/component tests before implementation; no live-key dependence in automated tests. | ✅ PASS |
| III. Simplicity | One existing project, native fetch, existing settings/species/cache records, existing design components, no new dependency or generic multi-provider framework. | ✅ PASS |
| IV. Modular by Contract | Provider transport, enrichment orchestration, storage/export, and UI boundaries are documented in `contracts/`; adapter and cross-module behavior have contract/integration tests. | ✅ PASS |
| V. Observable Failures | Every external failure has a visible specific state; every provider-I/O or persistent-mutation operation emits one structured terminal event with safe identity, outcome, status, timestamp, and actionable nextAction; no silent fallback, event duplication, or raw secret/URL logging. | ✅ PASS |
| Quality Standards | All user-facing states are specified; no real credential appears in artifacts; existing strict checks remain release gates and the pre-existing build-size warning is recorded. | ✅ PASS |

**Post-design re-check (after Phase 1)**: ✅ PASS. `data-model.md`, `contracts/`, and `quickstart.md` preserve the single-project/test-first design, explicit public boundaries, backward-compatible storage, visible sanitized failures, and credential safety. No unresolved clarification remains for species/care-guide scope. The only release gate is opt-in validation of the user's actual provider entitlement and authenticated browser behavior; it does not block task generation. Complexity Tracking remains empty.

## Project Structure

### Documentation (this feature)

```text
specs/003-perenual-enrichment/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── perenual-adapter.md
│   ├── enrichment-service.md
│   └── storage-export.md
└── tasks.md             # Created later by /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── services/
│   ├── enrichment.ts             # Cache-first orchestration, refresh atomicity, bundled fallback
│   ├── perenual.ts               # Injected native fetch, validation, timeout, sanitized failures
│   └── perenual-mapping.ts       # Pure response validation, matching, and content/plan mapping
├── data/
│   ├── db.ts                     # Backward-compatible optional record fields/defaults
│   ├── repositories.ts           # Origin-aware species, match, source cache, transactional add
│   └── export.ts                 # Backup v2 external-species portability; v1 import retained
├── components/
│   ├── settings/                 # Credential validation/enable/disable/remove; preserve settings
│   ├── plant-detail/
│   │   ├── InfoSection.tsx       # Separate bundled/Perenual attributed content
│   │   └── SpeciesMatchPicker.tsx# Ambiguous candidate selection
│   └── add-plant/                # Combined local/external discovery and editable plan review
├── design/
│   └── atoms/                    # TextField password semantics; Combobox result metadata
└── domain/                       # Reuse scheduling rules; no remote-data dependency

tests/
├── unit/                         # Mapping, matching, and starting-plan rules
├── contract/                     # Injected-fetch adapter, storage, cache, and export contracts
└── component/                    # Settings, detail, ambiguity, discovery, and failure flows

scripts/
└── smoke.mjs                     # Existing browser smoke path; live provider checks remain opt-in
```

**Structure Decision**: Extend the existing single-project feature modules. Provider-specific code is isolated under `src/services/`; all persistent writes stay in repositories; UI consumes the design layer and service/repository contracts rather than provider responses directly. No backend, package, state library, or parallel plant model is introduced.

## Complexity Tracking

No constitutional violations or additional complexity require justification.
