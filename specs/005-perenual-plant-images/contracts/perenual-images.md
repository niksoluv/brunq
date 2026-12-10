# Contract: Perenual Image & Provider-Page Extension (005)

Feature: [plan.md](../plan.md) · Extends
`specs/003-perenual-enrichment/contracts/perenual-adapter.md` and its data model.
This contract **supersedes** the 003 rules "ignore images" and "no remote images"
for plant display only; all credential, transport, quota, retry, and error rules
of 003 remain in force.

## 1. Mapping input

Only the v2 species-details `default_image` object is read. Documented fields:

```text
image_id, license, license_name, license_url,
original_url, regular_url, medium_url, small_url, thumbnail
```

`other_images`, photo collections, and any other provider media are ignored.

## 2. Normalization (`mapDefaultImage(raw): PerenualImage | undefined`)

- Never throws for image data: a missing/null/not-an-object value, or one with no
  usable URL, returns `undefined` and leaves the details response valid.
- URL candidates must be absolute `https:` URLs with a host and no embedded
  username/password; otherwise the next candidate is tried.
- Hero URL preference: `regular_url` → `medium_url` → `small_url` →
  `original_url` → `thumbnail`.
- Thumbnail URL preference: `thumbnail` → `small_url` → `regular_url` →
  `medium_url` → `original_url`.
- License: `licenseName` = trimmed non-empty `license_name`; `licenseUrl` =
  `license_url` when it passes the URL rules. Either may be absent independently.
- Output shape: `{ url, thumbnailUrl, licenseName?, licenseUrl? }` — no raw
  provider object, no HTML, no credential.

## 3. Provider plant-page URL (`perenualSpeciesPageUrl(externalId)`)

```ts
function perenualSpeciesPageUrl(externalId: unknown): string | undefined
```

- Returns
  `https://perenual.com/plant-species-database-search-finder/species/<id>`
  for a positive safe integer;
- returns `undefined` otherwise;
- never includes a credential, query key, or `/api/` route.

## 4. Storage and identity

- The normalized image is embedded in `PerenualSpeciesDetails.image` inside the
  existing cached care-info payload; no schema/store change.
- Display reads use the existing identity-checked snapshot read: the image is
  shown only while `snapshot.externalSpeciesId` equals the species' confirmed
  `perenual.selectedId`.
- A failed refresh keeps the last good snapshot (and image). A changed/cleared
  match hides the previous identity's image.
- Backups/exports keep excluding care-info snapshots; species definitions do not
  gain image fields.

## 5. Request surface

- No API request is added. Rendering an image issues only an ordinary browser
  request to the stored public URL (`https:`), with no credential and
  `referrerPolicy="no-referrer"`.
- No proxy, re-hosting, service-worker runtime image cache, or downloader.

## 6. Test hooks (stable)

| Hook | Where | Purpose |
|---|---|---|
| `data-image-state="image" \| "placeholder"` | `PlantImage` root | Image/fallback assertions |
| `data-external="true"` | `ExternalLink` | Provider-link assertions |
| `data-license-url` | license link when present | License-link assertions |
| `externalSpeciesId` on the snapshot | existing shape | Identity-check assertions |
