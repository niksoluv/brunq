# Contract: Storage and Export

**Feature**: `003-perenual-enrichment` | **Status**: Design complete

Defines persistent writes and backup compatibility for the records in [data-model.md](../data-model.md). Existing storage access rules remain: components use repositories/live queries; domain modules have no storage or provider I/O.

## Repository additions

- Settings: narrow updates for enrichment credential/enabled/status and notification preference; no whole-row replacement from individual controls.
- Species: bundled-only queries for seeding/local search; combined lookup for plant detail; origin-aware duplicate detection; match-state persistence.
- Care info: `bySpeciesAndSource(localSpeciesId, sourceId)`, source-specific upsert/delete, and identity-checked reads. Existing `bySpecies` may support combined live rendering but never newest-across-sources selection.
- External add: one Dexie transaction covering `species`, `plants`, and `careInfo` when a preview snapshot exists.
- Match change: one transaction covering `species` and `careInfo`, deleting only the prior Perenual source row.

No Dexie store/index change is needed. All new fields are optional/non-indexed and old rows receive defaults at read/use time. No production table is deleted or recreated for migration.

## Backup versions

```text
format: "brunq2.0-backup"
version: 1 | 2
exportedAt: ISO datetime
plants: existing BackupPlant[]
externalSpecies: BackupExternalSpecies[]   // required only for version 2
```

`BACKUP_VERSION` becomes 2. Validation accepts both 1 and 2. Version 1 retains its current shape and unknown-species behavior. Version 2 requires `externalSpecies` (possibly empty) and validates every entry before any mutation.

## Export rules

1. Export only external species definitions referenced by at least one exported plant; do not export the entire species table.
2. Copy allowlisted fields: local ID, common/botanical names, aliases, care baseline, baseline origin, source note, catalog origin, and confirmed Perenual ID.
3. Exclude settings, credentials, connection status/timestamps, match candidates, all care-info snapshots, provider raw responses, and remote images.
4. Existing plants, activities, and nested log entries retain their current allowlisted shape.
5. A backup containing no external-only plants is valid v2 with `externalSpecies: []`.

## Import rules

1. Parse and fully validate the complete document before mutation. Reject unsupported versions and malformed external species with field-specific errors that contain no credential or sensitive value.
2. For v2, require every external-only `plants[].speciesId` to resolve to an exported external definition. Bundled references resolve against the bundled catalog. Any unresolved external reference is a validation error rather than silently losing identity.
3. In one transaction covering species, plants, care logs, and care info:
   - Replace the external-only species set with validated imported definitions; never delete or reseed bundled records.
   - Add/put external definitions before resolving plant species references.
   - Replace plants and logs using existing replace-all, next-due recomputation, and log-collision rules.
   - Clear care-info caches atomically with the import rather than as a separate post-commit mutation.
4. For v1, preserve current behavior: bundled references resolve; unknown/external IDs degrade to null. External-only species left from a previous collection are removed as part of replace-all.
5. Keep settings and the personal credential untouched. Failed validation or any failed transactional mutation leaves the existing collection and caches unchanged.

## Security invariants

- No authenticated request URL is stored in `sourceUrl` or any backup field.
- No real credential appears in source, committed fixtures, diagnostics, errors, exports, or imported documents.
- Tests use a synthetic non-secret sentinel solely to prove exclusion and sanitization.
- Service-worker configuration precaches only application assets; it never runtime-caches authenticated Perenual traffic.

## Required contract tests

1. Old settings/species/cache rows load with enrichment disabled and bundled origins/defaults.
2. External rows cannot suppress bundled first-run seeding or alter bundled-only search results.
3. Match selection survives database close/reopen; changed match removes only the old Perenual snapshot.
4. External add and failed-add rollback leave no orphan plant/species/snapshot.
5. v2 export round-trips referenced external species and plants with unchanged schedules; unreferenced external definitions are excluded.
6. v1 import remains valid and preserves its unknown-species fallback.
7. v2 unresolved references/malformed definitions fail before mutation; existing data remains byte-for-byte equivalent after rejection.
8. Export JSON, errors, and diagnostic captures contain no credential sentinel; settings survive import and reminder toggles.
