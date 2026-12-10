# Quickstart: Perenual Plant Images & Provider Links

Feature: [plan.md](./plan.md) · Validation for the plants-list thumbnails, the
plant-info hero image/credit, and the provider-page link.

## Prerequisites

- `npm install` has been run; the working tree is at the 004 baseline.
- To exercise real cached content, enrichment must have been used at least once
  (Settings → Perenual enrichment with a personal key, then open an eligible
  plant), **or** a cached provider snapshot can be pre-seeded in DevTools →
  Application → IndexedDB → `brunq-plant-care` → `careInfo`.
- No credential may ever appear in a URL, DOM attribute, export, or log.

## 1. Automated verification (primary)

```powershell
npm test              # existing suites + new image/link tests
npm run typecheck
npm run lint
npm run build
```

New coverage to expect (written failing first):

- Unit: `default_image` extraction/normalization, URL rejection, license fields,
  variant preference, and `perenualSpeciesPageUrl` derivation
  ([contracts/perenual-images.md](./contracts/perenual-images.md)).
- Component: plants-list thumbnail/placeholder/credit; leading-card hero, credit,
  license link, `View on Perenual`; image-error fallback; no-match/no-snapshot
  states; identity change hides the previous image; both schemes
  ([contracts/plant-imagery-ui.md](./contracts/plant-imagery-ui.md)).
- Contract: cached snapshots (including images) remain excluded from backups.

## 2. Manual journey (run once per release)

Start `npm run dev`. Prepare one plant whose species has a confirmed Perenual
match with cached content (and, if possible, license metadata), and one plant
without provider content.

1. **Plants page images**: the matched plant's card shows its photo as a small
   thumbnail with the short `Photo: Perenual` credit; the unmatched plant shows
   the neutral placeholder. No card shows a broken image.
2. **Info page hero**: open the matched plant — the leading card shows the hero
   image with the plant name as its accessible description, plus `Photo:
   Perenual` and the license name (linking the license URL when present).
3. **Provider link**: `View on Perenual` opens a new tab at
   `https://perenual.com/plant-species-database-search-finder/species/<id>`,
   matching the confirmed species; the URL contains no key or `/api/` path.
   The unmatched plant shows no provider link.
4. **Image failure**: in DevTools → Network → request blocking, block the image
   host (or go offline and hard-reload) — the slot falls back to the placeholder
   with no broken icon; the rest of the page works.
5. **Identity change**: change the species' confirmed match (or set its state to
   `none`/a different `selectedId` in IndexedDB) — the old image/credit/page link
   disappear immediately; only identity-matching content is shown.
6. **Refresh**: `Refresh content` updates the image/credit atomically; a failed
   refresh keeps the last good image (failure path is component-tested).
7. **Both schemes**: repeat steps 1–2 in light and dark; images, placeholders,
   credits, and links stay legible with no new palette values.
8. **Regression**: plants-list navigation/keyboard activation, the schedule card,
   one-tap completion, inline corrections, history, and enrichment states behave
   exactly as before; a backup export contains no provider image/license data.

## 3. Exit criteria

- All automated commands green; new tests cover every FR (image, placeholder,
  credit/license, provider link, identity, failure/offline, both schemes).
- The manual journey passes with no credential anywhere and no behavior drift in
  step 8.
