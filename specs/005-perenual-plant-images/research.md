# Phase 0 Research: Perenual Plant Images & Provider Links

Feature: [plan.md](./plan.md) · [spec.md](./spec.md) · Date: 2026-12-10

No NEEDS CLARIFICATION markers survived the spec: the stack and the provider
integration already exist. The decisions below are design-shape decisions
resolved here.

## R1 — Provider image contract and validation

**Decision**: Extend the existing pure mapping to read the v2 species-details
`default_image` object. Documented fields (verified against
`perenual.com/docs/api`): `image_id`, `license` (integer), `license_name`,
`license_url`, `original_url`, `regular_url`, `medium_url`, `small_url`,
`thumbnail`. Only `default_image` is used; `other_images`/photo collections are
out of scope. Missing, null, or malformed image data means "no image" and never
invalidates the rest of the details response.

**Rationale**: The provider treats the image as one optional field amid many;
failing the whole snapshot because a third-party photo URL is absent would throw
away usable care content. Reading only the documented object avoids speculative
provider fields.

**Alternatives considered**:
- *Fail the snapshot on bad image data* — rejected: one optional photo would
  break content and refresh behavior.
- *Store all five variants* — rejected (YAGNI); only the two rendered sizes are
  stored.
- *Fetch the image and re-host it* — rejected: storage, licensing, and cache
  complexity outside the request.

## R2 — Size variants and normalization

**Decision**: Normalize at mapping time to the two sizes the UI renders:
- hero (`url`): `regular_url` → `medium_url` → `small_url` → `original_url` →
  `thumbnail`
- thumbnail (`thumbnailUrl`): `thumbnail` → `small_url` → `regular_url` →
  `medium_url` → `original_url`
Both require a valid absolute `https:` URL with a host and no embedded
username/password; anything else is skipped to the next candidate. The license is
captured as `licenseName` (non-empty string) and `licenseUrl` (`https:` only).

**Rationale**: Resolving the fallback once at the boundary keeps components
dumb and testable, and the stored payload small. The provider migrated image
storage in January 2026, so hosts are not whitelisted — only the scheme and
credential-free shape are enforced.

**Alternatives considered**: Resolving variants in components (rejected:
provider details leak into UI); whitelisting `www.perenual.com` (rejected: the
documented migration makes host pinning brittle); storing the raw object
(rejected: unbounded and unvalidated).

## R3 — Where the image lives; backups stay unchanged

**Decision**: Add an optional `image` value object to
`PerenualSpeciesDetails` (`src/data/db.ts`), which is already embedded in the
cached `CareInfoRow.payload.speciesDetails`. No new table, index, schema
version, or migration; Dexie stores the extra optional field inside the existing
document. Species catalog rows are not modified. Backups continue to exclude
care-info snapshots (003 storage-export contract), so provider images/license
never enter exports.

**Rationale**: Reuses the identity-checked, refreshable snapshot and its
"failed refresh never replaces last good" rule. Editing external species rows
would leak provider content into backup v2 and duplicate content sources.

**Alternatives considered**: New image store (rejected: migration + cleanup for
one field); species-row fields (rejected: backup/identity coupling).

## R4 — Reads: plant list and detail join

**Decision**: Read images only through the existing identity-checked snapshot
access (`careInfoRepository.perenualSnapshot(speciesId, selectedExternalId)`):
- Plants list: one `useLiveQuery` resolves plants, then per plant reads its
  species and, when `perenual.state === "matched"` with a numeric `selectedId`,
  the identity-checked snapshot; it returns a display row carrying the image.
- Plant info: `PlantDetailScreen` adds the same identity-checked read and passes
  the image plus the derived provider-page URL into the leading card.

**Rationale**: Matches the existing rule that content stored under a previous
identity is never shown. Live queries keep the list reactive after refresh or
match changes without a state library.

**Alternatives considered**: Reading `species.perenual` only (rejected: no image
there by design); N+1 API calls (rejected: no requests on render); denormalizing
the image onto plants (rejected: drift on refresh/match change).

## R5 — Public provider plant page

**Decision**: Derive the destination from the confirmed external ID:

```text
https://perenual.com/plant-species-database-search-finder/species/<externalId>
```

Verified live (e.g. `/species/2963` renders the Fiddle-leaf Fig page). The
v2 details response documents no page-link field. A pure
`perenualSpeciesPageUrl(externalId)` returns the URL only for a positive safe
integer and `undefined` otherwise. The link is rendered only for a confirmed
match, with `target="_blank"` and `rel="noopener noreferrer"`, and never contains
the credential or an API route.

**Rationale**: The public site's own pattern is the only documented-ish path;
composing it from the match identity avoids storing another provider field and
keeps the credential out of the DOM.

**Alternatives considered**: Root `https://www.perenual.com/` (rejected: not
plant-specific); a guessed query-string format (rejected: not observed);
calling an API to resolve a link (rejected: new request, credential in URL).

## R6 — Rendering: two atoms, fixed slots, credits

**Decision**: Add design atoms:
- `PlantImage` — MUI Box `component="img"`, `loading="lazy"`,
  `decoding="async"`, `referrerPolicy="no-referrer"`, fixed aspect ratio; on
  image error or missing `src` it renders a themed placeholder with the plant
  name as its accessible name.
- `ExternalLink` — MUI Link with `target="_blank"`,
  `rel="noopener noreferrer"`, visible text.
The list card shows a small thumbnail plus the short credit "Photo: Perenual".
The leading card shows the hero image, a credit line ("Photo: Perenual" plus the
license name linking the license URL when present), and a "View on Perenual"
link.

**Rationale**: Screens may import UI only through `src/design` (002 contract).
Fixed aspect slots prevent layout shift. Visible credits satisfy provider
licensing (CC BY / BY-SA metadata appears in the API) without inventing a
license when none is supplied.

**Alternatives considered**: Raw `<img>` in screens (rejected: design boundary);
MUI Image component (does not exist in this dependency); hiding the thumbnail
credit on the list (rejected: licensing safety).

## R7 — Offline, privacy, and request surface

**Decision**: No service-worker runtime image cache and no proxy in this
feature. Images are plain browser requests to the stored public URL; offline
they may come from the browser cache or fall back to the placeholder. No API
request is triggered by rendering; `referrerPolicy="no-referrer"` limits
referrer leakage. Cached images remain visible when enrichment is currently
disabled, consistent with cached-content visibility.

**Rationale**: Keeps the 003 service-worker contract and simplicity intact;
images are an enhancement, not content the app must guarantee offline.

**Alternatives considered**: Workbox runtime caching with size caps (deferred:
extra cache/eviction policy); downloading image bytes into IndexedDB (rejected:
schema bloat and licensing questions); proxying (no backend exists).

## R8 — Superseding the 003 image exclusion

**Decision**: This feature intentionally overturns 003's "ignore images" adapter
rule and its "no remote images" scope exclusion, for plant display only. 003
artifacts are left as historical records; 005's contracts document the
extension. No authenticated-request, quota, retry, or credential rule changes.

**Rationale**: The user explicitly requested provider images and a provider
page link; 003's exclusion was a scope decision for that feature, not a
permanent constraint.

**Alternatives considered**: Editing 003's spec/contracts retroactively
(rejected: they describe what 003 delivered); keeping the exclusion (contradicts
the request).

## R9 — Accessibility and both schemes

**Decision**: Image alt text is the plant title (`plantTitle(plant, species)`).
The placeholder is announced with the plant name plus "no photo". Credits are
plain text in existing muted/secondary tokens; license links are real links. The
layout keeps the image in a fixed slot so long names/small screens do not overlap
the schedule rows. Both existing color schemes use theme tokens only.

**Rationale**: FR-004/FR-011/FR-012 and SC-005; no new palette values.
