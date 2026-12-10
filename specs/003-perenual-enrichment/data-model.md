# Data Model: Perenual Plant Enrichment

**Feature**: `003-perenual-enrichment` | **Date**: 2026-12-10

Reads: [spec.md](spec.md) · [research.md](research.md) · [storage/export contract](contracts/storage-export.md)

## Compatibility rules

- Existing Dexie database version 1 and all existing records remain valid. New fields are optional and non-indexed; no store, index, or database-version change is required.
- Missing `catalogOrigin` means `bundled`; missing `baselineOrigin` means `bundled`; missing `perenual` match means unresolved; missing `enrichmentEnabled` means `false`.
- Existing plant IDs, species IDs, activities, and care logs are never migrated or recomputed for enrichment.
- Personal credentials, settings, match candidates for bundled species, and cached provider content are device-local and excluded from backups.

## 1. External Connection Preference

Extends the existing `SettingsRow` (single row with `id: "settings"`):

| Field | Type | Rules |
|---|---|---|
| `enrichmentApiKey` | `string?` | Existing field. Non-empty when configured; passed only to the Perenual adapter; never displayed unmasked, exported, logged, or copied to another entity. |
| `enrichmentEnabled` | `boolean?` | Default `false`. Can be true only with a configured credential that passed validation. |
| `enrichmentStatus` | `"connected" \| "invalid" \| "forbidden" \| "quota"?` | Latest persistent blocking/connection outcome. Absent before validation or after credential removal. |
| `enrichmentStatusAt` | `string?` | ISO datetime for `enrichmentStatus`; no message, URL, or credential attached. |

Transient UI status additionally includes `disabled`, `unconfigured`, `validating`, `loading`, `offline`, `timeout`, `network`, `service`, and `invalidResponse`. These need not be persisted.

### State transitions

- `unconfigured → validating → connected`: validate the entered credential first; only then save it with `enrichmentEnabled: true` and status `connected`.
- Failed replacement validation leaves the previous saved credential and enabled state unchanged; the new value remains only in the masked input for correction.
- `connected → disabled`: set `enrichmentEnabled: false`, retain the credential and all caches.
- `disabled → connected`: re-enable only after validation or an explicit reconnect action.
- `connected/disabled → unconfigured`: remove the credential, set enabled false, clear connection status, and preserve caches.
- Adapter outcomes `invalid`, `forbidden`, and `quota` persist a global block and timestamp. Automatic operations make no further requests while blocked; explicit reconnect/retry clears the block before attempting again.
- Notification-setting updates modify only `notificationsEnabled` and must preserve every enrichment field.

## 2. Species and Perenual Match

Extends the existing `SpeciesRow`; existing bundled fields and `careBaseline` remain unchanged.

| Field | Type | Rules |
|---|---|---|
| `catalogOrigin` | `"bundled" \| "perenual"?` | Missing/`bundled` for seed rows; `perenual` for an external-only species added by the user. |
| `baselineOrigin` | `"bundled" \| "perenual" \| "generic"?` | Identifies the source of `careBaseline`; missing means bundled. Existing plant schedules never read changes to this field retroactively. |
| `perenual` | `PerenualMatch?` | Provider lookup state for this local species. |

### `PerenualMatch`

| Field | Type | Rules |
|---|---|---|
| `state` | `"matched" \| "needsSelection" \| "none"` | Controls whether content may be fetched. |
| `selectedId` | `number?` | Positive integer; required for `matched`, forbidden otherwise. |
| `candidates` | `ExternalSpeciesSummary[]` | Required nonempty for `needsSelection`; empty for `matched`/`none`. Contains no credential or raw provider response. |
| `matchedBy` | `"botanical" \| "user" \| "external"?` | `botanical` for one exact automatic match, `user` for resolved ambiguity, `external` for an external-only addition. |
| `checkedAt` | `string` | ISO datetime of the latest match lookup/selection. |

### `ExternalSpeciesSummary`

- `id`: positive integer Perenual species ID.
- `commonName`: non-empty provider common name.
- `scientificNames`: validated string array; at least one value for matching.
- `otherNames`: string array, default empty when provider returns null/absent.

### Match invariants and transitions

- `unresolved → matched`: exactly one distinct exact normalized botanical/scientific match; persist `selectedId` and `matchedBy: botanical`.
- `unresolved → needsSelection`: multiple exact matches or one/more non-exact candidates; no species details/guides are requested until selection.
- `needsSelection → matched`: user selects one persisted candidate; persist `selectedId` with `matchedBy: user` and clear candidates.
- `unresolved → none`: provider returned no candidates; repeated views do not repeat the lookup.
- `none/needsSelection → ...`: only explicit match retry repeats resolution.
- `matched(A) → matched(B)`: user changes the selected candidate; update match and delete only the local species' old Perenual cache in one transaction.
- Bundled species ID and `careBaseline` never change during matching.
- External-only species uses local ID `perenual:<selectedId>`, `catalogOrigin: perenual`, a matched record with `matchedBy: external`, and its confirmed baseline.

### Repository visibility

- Bundled seed emptiness, bundled search, and the “50 bundled species” expectation consider only bundled records.
- General plant-detail lookup by local ID considers both origins.
- Duplicate detection compares normalized botanical names and retained Perenual IDs across both origins.

## 3. Perenual Enrichment Snapshot

Reuses `CareInfoRow` with stable ID `<localSpeciesId>::perenual`; bundled rows keep `<localSpeciesId>::bundled` and are never overwritten by this feature.

| Field | Type | Rules |
|---|---|---|
| `externalSpeciesId` | `number?` | Required when `sourceId` is `perenual`; must equal the species' selected Perenual ID. Prevents display under a changed match. |
| `sourceId` | `"perenual"` | Existing union member used by this feature. |
| `sourceName` | `string` | `Perenual`. |
| `sourceUrl` | `string` | Fixed public `https://www.perenual.com/`; never an authenticated request URL. |
| `fetchedAt` | `string` | ISO datetime of the completed successful retrieval; retained unchanged on failed refreshes. |
| `payload.speciesDetails` | `PerenualSpeciesDetails?` | Required for a successful Perenual snapshot; absent on bundled rows. |
| `payload.careGuides` | `CareGuideSection[]?` | Required array for a successful Perenual snapshot; empty means the provider has no guide. |

Existing bundled payload fields (`watering`, `light`, `temperature`, `tips`) remain supported. Perenual-specific fields are additive and optional at the storage-type level only for backward compatibility.

### `PerenualSpeciesDetails`

- `externalId`, `commonName`, `scientificNames`: required validated identity/name fields.
- Optional text/list display fields: `description`, `family`, `origin`, `type`, `cycle`, `watering`, `sunlight`, `careLevel`.
- `wateringIntervalDays`: optional exact integer 1–120 derived only from a structured day benchmark containing one integer. Ranges, prose, other units, null, and missing values produce no interval.
- Remote image/HTML fields are ignored; raw responses are not persisted.

### `CareGuideSection`

- `id`: provider section identifier.
- `type`: non-empty provider section type, preserved as plain text.
- `description`: non-empty plain-text guidance.
- Every guide item must belong to the selected external species; all guide pages are retrieved and validated before the snapshot is committed.

### Cache consistency

- Species details and guide responses are fetched/validated as one logical operation, followed by one cache `put`.
- Empty guide data is valid and produces `careGuides: []` plus a specific empty state.
- Any transport, authorization, quota, timeout, or validation failure performs no cache write.
- Reads select bundled and Perenual rows independently; never choose only the newest across sources.
- Cache reads remain available when disabled, credential-less, blocked, or offline. Request gating never hides cached content.

## 4. Starting Care Plan Proposal

A transient preview for external-only addition, persisted only when the user confirms:

| Field | Type | Rules |
|---|---|---|
| `externalId` | positive integer | Identifies the previewed external species. |
| `wateringIntervalDays` | integer 1–120 | Exact validated provider value when available; otherwise an unambiguous cadence from the care guide's watering section (e.g. “once a week” → 7); otherwise `14`. Editable before saving. |
| `origin` | `"perenual" \| "generic"` | Labels the proposed value as externally supplied (exact benchmark or guide cadence) or generic. |
| `activities` | watering only | No fertilizing, repotting, or humidity activity is created by default. Additional activities may be added manually later. |

Guide-cadence derivation is a proposal fallback only: ranges (“every 2–3 weeks”), out-of-range values, and prose without a cadence still fall back to the generic 14-day plan. It never changes `PerenualSpeciesDetails.wateringIntervalDays`, and it never rewrites the schedule of an existing plant — existing intervals change only through the user's explicit adjustment.

On confirmation, use existing `createCarePlan` with the confirmed watering value, no fertilizing/repotting values, and `humidityCare: "none"`. Persist the external species, new plant, and any successfully previewed Perenual snapshot in one transaction. The plant's optional display name/location are local-only and never enter provider requests.

## 5. Backup Document v2

Existing v1 fields remain: `format`, `version`, `exportedAt`, and `plants[]` with nested activities/log entries. Version 2 adds:

| Field | Type | Rules |
|---|---|---|
| `version` | `1 \| 2` | Export writes `2`; validation/import accept both `1` and `2`. |
| `externalSpecies` | `BackupExternalSpecies[]` | Required in v2, empty when no exported plant references external-only species. Contains only definitions referenced by exported plants. |

### `BackupExternalSpecies`

| Field | Type | Rules |
|---|---|---|
| `id` | `string` | Non-empty local ID in the form `perenual:<selectedPerenualId>`; must be referenced by at least one exported plant. |
| `selectedPerenualId` | `number` | Positive integer copied from the external-only species' confirmed `PerenualMatch.selectedId`; must match the `id` suffix. |
| `commonName` | `string` | Non-empty common name copied from the local external species. |
| `botanicalName` | `string` | Non-empty botanical name copied from the local external species. |
| `aliases` | `string[]` | Existing aliases array; may be empty. |
| `careBaseline` | existing `SpeciesRow.careBaseline` | Confirmed baseline copied without recalculation; its existing `wateringIntervalDays` is an integer 1–120 and other baseline constraints remain unchanged. |
| `baselineOrigin` | `"perenual" \| "generic"` | Must match the source of the confirmed baseline; `bundled` is invalid for this external-only record. |
| `sourceNote` | `string` | Existing non-empty public source note; no authenticated URL or credential. |
| `catalogOrigin` | `"perenual"` | Required literal identifying an external-only record. |

All nine fields are required in a v2 external-species entry. Candidates, snapshots, connection status, settings, and credentials are excluded.

- Export version becomes 2; import accepts both 1 and 2.
- Every v2 external plant reference must resolve to a validated exported external definition or an existing bundled species.
- Import validation completes before mutation. External-only species are restored before plant references are resolved, in the same transaction as plant/log replacement.
- Import replaces the external-only species set but leaves bundled records and their match metadata intact; v1 unknown-species behavior remains `speciesId: null`.
- Import continues recomputing `nextDueAt`, handling log-ID collisions, retaining settings, and clearing all care-info caches.
- Restored external-only plants retain names, external identity, and their imported schedules offline; provider content can be retrieved again after the user configures enrichment on that device.

## Relationships

```text
Settings (one device-local row) ──gates──> Perenual requests

SpeciesRow (bundled or external-only)
  ├── 0..1 PerenualMatch ──selectedId──> Perenual species identity
  ├── 0..* PlantRow through existing PlantRow.speciesId
  ├── 0..1 bundled CareInfoRow
  └── 0..1 Perenual CareInfoRow ──externalSpeciesId must equal selectedId

ExternalSpeciesDraft (transient preview)
  └── confirmation ──> external SpeciesRow + new PlantRow + optional Perenual snapshot
```
