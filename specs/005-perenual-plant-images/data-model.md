# Data Model: Perenual Plant Images & Provider Links

Feature: [plan.md](./plan.md) · [spec.md](./spec.md) · Date: 2026-12-10

## Summary

No table, index, schema version, or default changes. One optional value object is
added inside the already-cached provider snapshot, and one URL is derived from the
confirmed external identity. Provider images and license metadata remain inside
the care-info cache and therefore stay out of backups/exports.

## Entities

### PerenualImage (new value object, embedded)

| Field | Type | Rules |
|---|---|---|
| `url` | string | Absolute `https:` URL with a host and no username/password. Hero size, chosen at mapping time: `regular_url` → `medium_url` → `small_url` → `original_url` → `thumbnail`. |
| `thumbnailUrl` | string | Same URL rules. List size: `thumbnail` → `small_url` → `regular_url` → `medium_url` → `original_url`. |
| `licenseName` | string? | Non-empty provider `license_name`; absent when missing/blank. |
| `licenseUrl` | string? | Absolute `https:` URL without credentials; absent when missing/invalid. |

Invariants: the object exists only when at least one usable image URL was found;
`licenseName`/`licenseUrl` never invent values; no raw provider object is stored.

### PerenualSpeciesDetails (extended, `src/data/db.ts`)

Existing validated species fields plus:

| Field | Type | Rules |
|---|---|---|
| `image` | `PerenualImage?` | Optional; absent means "the provider offered no usable image". Never invalidates the rest of the details. |

Stored inside `CareInfoRow.payload.speciesDetails`; the care-info row shape,
source/attribution, `fetchedAt`, and `externalSpeciesId` identity check are
unchanged.

### Derived: Provider plant page URL

Not stored. Computed from the **confirmed** external identity:

```text
https://perenual.com/plant-species-database-search-finder/species/<externalId>
```

`externalId` must be a positive safe integer; otherwise no link is produced. The
URL contains no credential and is never an API route.

### Read models (component-level, not persisted)

| Read model | Fields | Source |
|---|---|---|
| Plant list row | `plant`, `image?` (`thumbnailUrl`, credit), `species?` | plants → species → identity-checked snapshot |
| Plant detail view | `image?` (hero `url`, license), `providerPageUrl?` | `image`: confirmed match + identity-checked snapshot; `providerPageUrl`: confirmed match identity → derived URL (not the snapshot) |

## Read and identity rules

1. An image is read only from the snapshot whose `externalSpeciesId` equals the
   species' current confirmed `perenual.selectedId` (existing
   `careInfoRepository.perenualSnapshot`).
2. No confirmed match, no cached snapshot, or no `image` → placeholder; no image
   request is made.
3. Cached images remain visible when enrichment is currently disabled or the
   credential was removed — the existing cached-content rule.
4. A failed snapshot refresh retains the last good snapshot (and its image); a
   changed match hides the previous identity's image immediately.

## State transitions

**Snapshot write / refresh** (existing path, payload gains `image`):
details (with normalized image) + guides → one atomic care-info `put` for the
confirmed identity. Failure writes nothing.

**Match change** (existing path): a new confirmed identity changes what the
identity-checked read returns; the old image is never displayed. A match reset
hides images until new content is cached.

**Image load** (browser): request the stored public URL; success renders the
image, failure swaps to the themed placeholder (no broken icon, no raw error).

## Validation summary

| Input | Accepted | Rejected → effect |
|---|---|---|
| image URL | absolute `https:`, has host, no `user:pass` | skip candidate |
| license URL | absolute `https:`, has host, no `user:pass` | omit license link |
| license name | non-empty trimmed string | omit license name |
| external ID for page link | positive safe integer | omit link |
| missing `default_image` | — | no image, content intact |

## Explicitly unchanged

- No store/index/schema-version/default change; no migration.
- Care-info row shape, source attribution, identity check, and refresh atomicity.
- Backup/export v2: care-info snapshots (including images/license) remain
  excluded; species definitions in backups are unchanged.
- No change to authenticated API routes, credential handling, quota, retries, or
  service-worker caching.
- Plant/species/activity/history data and the schedule rules are untouched.
