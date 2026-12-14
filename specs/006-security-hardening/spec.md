# Feature Specification: Security Hardening

**Feature Branch**: `Not created`  
**Created**: 2026-12-11  
**Status**: Approved remediation plan

**Input**: User request: "fix any security issues you can find"

## Threat model and confirmed findings

This is a single-user, local-first PWA with no backend authorization boundary. Relevant attackers are a malicious backup selected by a user, a malicious/compromised provider response, a crafted application link, and a reachable development/test service. The audit found no DOM-XSS sink, committed secret, credential export, or service-worker API-runtime-cache path.

Confirmed targets are development dependency advisories; unbounded backup/provider processing; malformed-hash startup failure; backup schema/identity violations; credential-bearing request cache/redirect/ambient-credential exposure; stale completion writes and inconsistent exports; and raw backup/error-boundary diagnostics.

## User Story 1 — Restore backups safely (P1)

A user can restore a valid v1/v2 backup while malformed or resource-exhausting documents are rejected visibly before any mutation.

### Acceptance scenarios

1. An oversized file is rejected before `file.text()` and before either confirmation dialog.
2. Impossible dates, duplicate plant/log IDs, missing/duplicate activity types, unsafe IDs, overlong fields, and excessive collections produce bounded field-specific errors without changing plants, history, species, cache, or settings.
3. Every plant has exactly one watering activity and at most one of each four activity types.
4. Intervals remain compatible with the domain: any positive safe integer is accepted when canonical due-date recomputation produces a valid `YYYY-MM-DD`; unsafe or overflowing values are rejected. There is no new universal 365/730-day cap.
5. Valid v1/v2 round trips, unknown bundled slugs, canonical external identities, and the two-step replace-all confirmation remain intact.
6. Malformed JSON and wrong format/version errors never include input excerpts, arbitrary serialized values, credentials, or local paths.

## User Story 2 — Bound provider processing and credential exposure (P1)

A user enabling Perenual receives sanitized failures while provider responses cannot cause unbounded body parsing, guide request storms, or section accumulation.

### Acceptance scenarios

1. Every provider request retains the fixed HTTPS origin and required query key, uses no browser credentials/referrer, rejects redirects, bypasses HTTP cache, and keeps the existing overall 10-second deadline.
2. JSON bodies larger than 512 KiB are cancelled/rejected before JSON parsing; chunked UTF-8 and exact-limit bodies work. Body-read aborts map to `timeout`; malformed/oversized bodies map to `invalidResponse` without raw content leakage.
3. At most 20 guide pages and 200 aggregate sections are accepted. Later pages must retain the initial page count and report the requested page. Extreme counts stop after the first response.
4. Provider IDs/counts are safe integers; result/name/section collections respect documented limits. Guide arrays are appended without variadic spread.
5. No live-provider verification or new authentication scheme is claimed; feature 003 T045 remains pending.

## User Story 3 — Preserve navigation and storage integrity (P1)

A user opening a malformed link or performing rapid/cross-tab actions gets a safe route and consistent plant/history/backup state.

### Acceptance scenarios

1. Malformed percent-encoded plant hashes fall back to overview without throwing or logging the raw hash; valid routes and encoded IDs remain unchanged.
2. Two completions started from the same plant snapshot preserve both current schedule updates and both history entries.
3. Completion against a deleted plant or an activity absent from the current row rejects without an orphan log.
4. Backup export reads plants, logs, and species in one Dexie read transaction.

## User Story 4 — Reduce diagnostic exposure and maintain tooling (P2)

A user receives actionable fixed error messages without raw backup/error details, while development dependencies receive compatible security updates.

### Acceptance scenarios

1. Backup read/import/export failures retain visible safe UI messages and fixed first-party log signals without raw error objects.
2. The error boundary does not render raw `error.message`; its own log call has no raw error argument. React development logging is not claimed as controlled.
3. The history note input enforces the existing 500-character schema limit.
4. Vitest is upgraded to patched `^4.1.12`, compatible with Node >=20 and the installed Node 22.2 runtime. Vulnerable nested Vite/esbuild/tinypool copies are removed. Any remaining Workbox glob issue uses only a workbox-build-scoped glob 14.0.9 override with patched minimatch resolution.
5. README distinguishes API calls from cached public image loads and accurately describes query-key and IndexedDB limitations.

## Functional limits

- Backup JSON: at most 10 MiB measured as UTF-8 bytes before parsing.
- Plants/external species: 1,000 each; activities: 1–4 per plant with unique types and exactly one watering.
- Logs: 10,000 per plant and 50,000 per document; globally unique IDs.
- IDs/species references: 128 characters; aliases: 50 per external species; external common/botanical/alias names: 200 characters; source note: 1,000; `exportedAt`: 64.
- Existing display/location 60-character and care-note 500-character limits remain.
- Provider response: 512 KiB; list results: 1,000; guide retrieval: 20 pages/200 sections; provider names/aliases align with backup limits.

## Non-goals

No header-based Perenual authentication, reversible credential encryption, unverified CDN allowlist/private-IP filter, DNS-rebinding claim, hosting/CSP configuration, broad console cleanup, schema migration, backup version bump, CI, new runtime dependency, forced audit fix, or unrelated refactor.

## Success criteria

- Every production fix has a regression test observed failing for the original behavior before implementation, then passing.
- Existing valid backup and offline/provider tests pass; no credential or personal content enters new fixtures/diagnostics.
- Full tests, strict typecheck, lint, and PWA build pass.
- `npm audit` reports zero known vulnerabilities, or delivery explicitly remains incomplete with the precise residual advisory.
- Generated service worker still has no Perenual runtime API/image cache route.
- Conditional provider image-host trust, same-origin IndexedDB access, deployment headers, and live-provider verification are reported as residual limitations.
