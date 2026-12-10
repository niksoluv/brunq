# Contract: Enrichment Service and UI Integration

**Feature**: `003-perenual-enrichment` | **Status**: Design complete

Defines the application-facing enrichment boundary. It orchestrates the [Perenual adapter](perenual-adapter.md) and [storage/export contract](storage-export.md); provider responses never leak into components or domain scheduling.

## Public operations

```ts
connectPerenual(credential): Promise<void>;
disablePerenual(): Promise<void>;
removePerenualCredential(): Promise<void>;

resolvePerenualMatch(localSpeciesId, options?: { retry?: boolean }): Promise<PerenualMatch>;
selectPerenualMatch(localSpeciesId, externalId): Promise<void>;
ensurePerenualSnapshot(localSpeciesId): Promise<CareInfoRow | null>;
refreshPerenualSnapshot(localSpeciesId): Promise<CareInfoRow>;
previewExternalSpecies(externalId): Promise<ExternalSpeciesDraft>;
searchExternalSpecies(query): Promise<ExternalSearchResult[]>;
addExternalPlant(confirmedDraft): Promise<PlantRow>;
```

`ExternalSpeciesDraft` contains the selected external identity, validated details, care-guide array, source/retrieval metadata, and editable starting-plan proposal. `ExternalSearchResult` adds `duplicateOfLocalSpeciesId?: string` to an external summary. `confirmedDraft` additionally contains local-only optional plant name/location and the confirmed watering interval.

The existing bundled `getCareInfo` operation remains available and independent. No FAQ operation or payload exists.

## Connection lifecycle

1. `connectPerenual` trims no credential characters, rejects an empty value without a request, validates through the adapter, and only then stores the credential with enabled=true/status=connected.
2. A failed first connection stores no credential. A failed replacement leaves the previous working configuration untouched and reports a specific safe error.
3. Disable changes only enabled=false and preserves credential/cache. Remove clears credential, enabled, and connection status while preserving cache. Reminder toggles use narrow settings patches and cannot erase enrichment fields.
4. Persistent invalid/forbidden/quota outcomes block automatic operations. An explicit reconnect/retry is required to clear that block and try again.

## Match resolution

1. Read the local species and its persisted match. A matched state needs no search. `needsSelection` returns persisted candidates. `none` returns no match without another request. Only `retry: true` repeats a resolved lookup.
2. Automatic resolution is allowed only when exactly one distinct provider candidate has an exact normalized botanical/scientific-name match. Persist that ID with `matchedBy: botanical`.
3. Multiple exact matches or any non-exact candidate set becomes `needsSelection`; no details or guide request occurs until `selectPerenualMatch` receives one of the persisted candidate IDs.
4. Empty candidates become `none`. Selection/update and deletion of the prior Perenual snapshot are one transaction. Bundled identity, baseline, and plant schedules are untouched.

## Cache-first snapshot sequence

1. Read the source-specific cached Perenual row and verify its `externalSpeciesId` equals the currently selected ID. Return it without a provider request, even when disabled, offline, keyless, or globally blocked.
2. With no valid cache, gate requests on enabled=true, configured credential, online state, and no persistent invalid/forbidden/quota block. Return a specific status without throwing away bundled content.
3. Resolve/confirm the match if necessary. `needsSelection` and `none` return no snapshot and no content requests.
4. For a matched ID, retrieve details and all guide pages, validate both, then write exactly one Perenual snapshot. Empty guides are a valid cached result.
5. `refreshPerenualSnapshot` bypasses cache for content only, requires the same gates, and preserves the original snapshot/timestamp on every failure. Match retry is a separate explicit action for no-match/candidate states.
6. Single-flight keys are `match:<localSpeciesId>` and `snapshot:<localSpeciesId>`; StrictMode/repeated views share the in-flight operation. There are no automatic retries or background refreshes.

## External discovery and addition

1. Bundled search remains unchanged when enrichment is disabled/unavailable. External search requires the connection gates and returns only the first provider result page with duplicate annotations.
2. Duplicate detection uses retained external ID first, then exact normalized botanical name. UI identifies likely duplicates and focuses the existing species flow instead of creating a duplicate.
3. `previewExternalSpecies` retrieves validated details and guides for an external-only selection. A valid details response is required for external-only add; an empty guide array is acceptable. If preview is unavailable, the user can still add through the existing species-unknown/generic local flow.
4. The preview proposes exact provider watering days when present, otherwise generic 14-day watering. It contains no other default recurring activities. The user must confirm the final interval (integer 1–120).
5. `addExternalPlant` writes the external species, new plant, and any valid preview snapshot in one transaction. It never calls plant update for an existing plant. Existing plant activities are structurally outside every enrichment operation.

## Structured diagnostics

Every underlying operation that performs provider I/O or a persistent mutation emits exactly one terminal structured event. Concurrent callers sharing a single-flight operation do not duplicate its event. Cache-only, disabled, keyless, and blocked reads need no event.

```ts
interface EnrichmentDiagnosticEvent {
  operation: "connect" | "disable" | "removeCredential" | "match" | "selectMatch" |
    "ensureSnapshot" | "refreshSnapshot" | "search" | "preview" | "addExternalPlant" | "addActivity" | "importBackup";
  outcome: "success" | "failure" | "blocked" | "needsSelection" | "none";
  at: string;                         // ISO datetime
  localSpeciesId?: string;
  externalSpeciesId?: number;
  code?: string;                      // sanitized adapter/repository error code
  httpStatus?: number;
  nextAction: string;                 // fixed safe action code, e.g. "none", "checkCredential", "checkConnection", "retryLater", "selectMatch", "checkStorage", "checkBackup"
}
```

Events MUST NOT include credentials, authenticated/public request URLs, raw provider bodies/errors, search text, plant display names, locations, schedules, care history, or settings objects. A failure event never replaces the visible user error. Tests assert event count, required fields, safe next action, single-flight deduplication, and absence of sensitive sentinels.

## UI contracts

### Settings

- Masked credential input with password semantics; no saved value rendered into the field.
- Explicit validate/enable, replace, disable, and independent remove actions.
- Visible states for validating, connected, disabled, invalid, forbidden/plan restriction, quota, offline, timeout, network/browser failure, and invalid response.
- Cached provider content remains readable after disable/removal.

### Plant detail

- Bundled and Perenual sections render side by side conceptually, each with its own source/retrieval time; no newest-across-sources selection.
- Candidate picker lists common/scientific names and persists the selected match.
- Species details and guides are independent sections. Empty guides show “Perenual has no care guide for this species”; available details remain.
- Loading always resolves to content or a terminal visible status; explicit Refresh/Retry actions are available.
- Raw provider errors are never logged. Cached offline content keeps its original retrieval timestamp.

### Add plant

- Existing bundled options and external options use collision-free IDs and clear origin/duplicate labels.
- External selection shows a preview and editable watering plan before Save.
- Generic proposal text explicitly says watering every 14 days is a generic starting point; exact provider values are labeled as Perenual-supplied.
- Existing bundled add behavior and unknown-species fallback remain available.

## Required integration tests

- Connection validation/replacement/disable/removal and reminder/enrichment settings coexistence.
- Exact-match persistence, ambiguous no-content-before-selection, selection persistence, no-match caching, and transactional rematch invalidation.
- Cache hit/20 openings with no request; StrictMode single-flight; failed refresh preserves last good snapshot; no automatic blocked/quota retries.
- Bundled and Perenual content both visible with correct attribution; no provider request when disabled/offline/keyless.
- External search duplicate handling, preview, exact/generic plan confirmation, transactional add, and deep equality of all pre-existing plant activities.
- All error paths have visible terminal messages and sanitized diagnostics.
