# Implementation Plan: Security Hardening

**Branch**: Not created | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)

## Summary

Apply bounded, test-first fixes at the existing router, backup, provider, and Dexie boundaries. Patch development/build advisories compatibly. No runtime dependency, storage migration, backup version change, hosting configuration, or architectural replacement.

## Technical context

React 18, strict TypeScript, Dexie 4, native fetch, Vite 6, jsdom/Vitest. Installed runtime: Node 22.2; documented support remains Node >=20. Upgrade only Vitest to `^4.1.12`; Vitest 5 is incompatible with Node 22.2. If npm audit still flags Workbox's glob after that upgrade, override only `workbox-build`'s glob to 14.0.9 and resolve patched minimatch 11.x. Never use `npm audit fix --force`.

Baseline on the unchanged tree: 40 files/463 tests, typecheck, lint, and PWA build pass. Existing non-fatal warnings remain out of scope. Full audit: 9 dev/build findings (6 moderate, 1 high, 2 critical). Production-only audit: 0 vulnerabilities.

## Boundary design

| Boundary | Control |
|---|---|
| Router | Catch only `decodeURIComponent` failure for plant IDs; return overview without logging the hash. |
| Backup bytes | 10 MiB UTF-8 cap on `File.size` before reading and on JSON text before parsing; use exact byte measurement, not character count alone. |
| Backup collections | 1,000 plants; 1,000 external species; 1–4 unique activities with exactly one watering; 10,000 logs/plant; 50,000 logs/document; 50 aliases/species. |
| Backup text/identity | IDs/species references 128; external common/botanical/alias text 200; source note 1,000; `exportedAt` 64; display/location 60; note 500. External IDs are positive safe integers and canonical `perenual:<decimal>` references. |
| Backup dates | Reuse `isValidISODate`; guarded canonical `nextDueAt(anchorOf(...), intervalDays)` validation. Preserve every positive safe custom interval whose derived date is valid; no universal maximum. |
| Backup errors | Fixed wrong-format/version and malformed-JSON messages; no arbitrary `JSON.stringify`, parser excerpts, or raw caught values. Validation precedes all mutation. |
| Provider transport | Fixed origin/query-key routes; `cache:"no-store"`, `redirect:"error"`, `credentials:"omit"`, `referrerPolicy:"no-referrer"`; overall 10-second deadline unchanged. |
| Provider body | 512 KiB streaming cap; cancel/release oversized readers, decode complete UTF-8 once, parse once. Bounded `text()` fallback is only for nonstandard/injected responses without streams. Body abort remains `timeout`; oversize/malformed data is `invalidResponse`. |
| Provider mapping | Safe positive IDs/counts; coherent positive pagination; at most 1,000 list results, 50 names/aliases with 200-character text, and 200 sections/page. Unknown fields remain dropped. |
| Guide aggregation | At most 20 pages/200 total sections; subsequent pages retain initial `lastPage` and requested `currentPage`; append with iteration, never variadic spread. |
| Completion | Use caller input only for plant ID/type/date/note. Inside one RW transaction, re-read current plant, find current activity, derive the array, require update count 1, then insert log. |
| Export | One Dexie R transaction over plants, careLog, and species. Settings and careInfo remain excluded. |
| Privacy/UI | Fixed backup-path log signals; no raw error.message in error-boundary UI or raw error argument in its own log; history note maxLength 500. |

## Ordered implementation

1. Write this spec/plan/tasks; retain baseline results and audit RED evidence.
2. Upgrade Vitest, rerun all existing gates, then conditionally apply the Workbox-scoped override and verify dependency tree/PWA/audit.
3. Router RED tests, then safe decode fallback.
4. Backup contract RED tests, then validation/limits/safe errors. File-gate and privacy RED tests, then Settings changes. History maxLength RED, then implementation.
5. Migrate provider response test helpers to expose both `json()` and `text()` while production remains unchanged and green.
6. Provider RED/GREEN pairs in order: request options/safe IDs; bounded stream/text reading; guide pagination/aggregation and mapping bounds. Add only necessary text encoder/decoder test polyfills.
7. Completion and export snapshot RED tests, then Dexie transaction fixes.
8. Error-boundary privacy RED, then fixed UI/log behavior.
9. Correct README security semantics and run final tests, typecheck, lint, build, dependency tree, full audit, service-worker inspection, and diff review.

## Constitution check

- **Spec-driven**: these artifacts precede all production/dependency edits.
- **Test-first**: tasks separate every RED test from its GREEN implementation; the failing audit is the dependency RED.
- **Simplicity**: one project, no new runtime dependency, no speculative abstraction; small helpers stay at existing boundaries.
- **Modular by contract**: public function shapes and backup version remain stable; cross-module contracts are covered by existing and new contract tests.
- **Observable failures**: validation/provider/storage failures remain visible and sanitized; no error path is silently swallowed.

## Residual limitations

Provider-controlled arbitrary HTTPS image hosts remain intentional; no unverified allowlist or incomplete DNS-rebinding defense is added. Same-origin scripts can read IndexedDB; adjacent-key encryption would not help. CSP/HSTS/frame-ancestors require hosting configuration not present here. Live Perenual behavior remains feature 003 T045 and cannot be verified with synthetic tests.
