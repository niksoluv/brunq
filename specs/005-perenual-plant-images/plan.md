# Implementation Plan: Perenual Plant Images & Provider Links

**Branch**: `005-perenual-plant-images` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/005-perenual-plant-images/spec.md`

## Summary

Show the confirmed Perenual match's photo on the plants list (thumbnail) and on
the plant info page (hero in the leading card), with a visible provider/license
credit, and link from the info page to the plant's public Perenual species page.
Images and license metadata come only from the already-cached, identity-checked
provider snapshot: the adapter learns to validate the v2 `default_image` object,
the snapshot payload gains an optional normalized image, and two small design
atoms (`PlantImage`, `ExternalLink`) render with a placeholder fallback and safe
new-tab behavior. No schema migration, no new dependency, no image proxy or
credential, and no change to backups (provider content stays excluded).

## Technical Context

**Language/Version**: TypeScript 5.7 (strict), React 18.3.1, Vite 6, Node.js ≥ 20 — existing toolchain, unchanged.

**Primary Dependencies**:

| Dependency | Problem it solves |
|---|---|
| Material UI through `src/design/` | `Box`/`Link` and theme tokens already exist; the new `PlantImage` and `ExternalLink` atoms build on them. |
| `dexie-react-hooks` live queries | The plants list joins plants → species → identity-checked provider snapshot reactively; no state library. |
| Existing Perenual adapter/mapping (`src/services/perenual*.ts`) | The raw response is already validated and cached; this feature extends that boundary instead of adding a second provider path. |

No new runtime or test dependency. No image package, no proxy, no downloader.

**Storage**: Existing Dexie stores only. `PerenualSpeciesDetails` gains an optional
`image` object inside the cached care-info payload; no table, index, version,
default, or migration change, and snapshots remain excluded from backups/exports.

**Testing**: Vitest 2, Testing Library, jsdom, fake-indexeddb. New unit tests for
image validation/normalization and provider-page URL derivation; component tests
for both screens (image, placeholder, credit, link, identity, error fallback);
existing suites guard unchanged behavior. TDD is required (constitution II).

**Target Platform**: Existing installable browser PWA on desktop and mobile; no backend.

**Performance Goals**: No API requests on render. The list is one live join over
local tables; thumbnails are small preferred variants, lazy-loaded with
`decoding="async"`, and the image slot reserves its aspect ratio so cards do not
shift. The info hero uses the regular-sized variant. Images are ordinary browser
requests against the stored public URL and may be served from the browser cache.

**Constraints**: Only identity-checked cached content is shown; never show an
image stored under a previous external identity. Public image/license/page URLs
must be `https:` with no embedded credentials; no authenticated API address is
ever rendered. Both existing color schemes must remain legible; all text is
English. The 003 exclusions "ignore images" and "no remote images" are explicitly
superseded by this feature (003 artifacts remain historical). No photo
identification, uploads, gallery, or server-side processing.

**Scale/Scope**: One personal user/device; two screens (plants list, plant info);
one optional image per cached species snapshot; one derived provider link.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Spec-Driven | Feature 005 spec, this plan, and design artifacts precede code; tasks come next in `tasks.md`. | ✅ PASS |
| II. Test-First | Mapping/URL unit tests and both screen component tests are written and observed failing before implementation; existing suites stay green. | ✅ PASS |
| III. Simplicity | No new dependency, no schema migration, no proxy/cache service; two small atoms and one optional cached field. | ✅ PASS |
| IV. Modular by Contract | Image validation lives in the documented adapter/mapping contract; UI consumes documented design atoms; cached reads stay behind repositories. | ✅ PASS |
| V. Observable Failures | A failed image load degrades to a labeled placeholder; malformed provider image data yields "no image" without breaking content; no raw errors or silent gaps. | ✅ PASS |
| Quality Standards | English credit/link/alt text; no credential in URLs, artifacts, or fixtures; strict gates remain release requirements. | ✅ PASS |

**Post-design re-check (after Phase 1)**: ✅ PASS. `data-model.md`, `contracts/`,
and `quickstart.md` keep the single-project, test-first design: the provider
image is optional and validated at the adapter boundary, reads are
identity-checked cached snapshots, the UI is two backward-compatible atoms, and
no storage, backup, or dependency surface changes. No unresolved clarification.

## Project Structure

### Documentation (this feature)

```text
specs/005-perenual-plant-images/
├── plan.md                 # This file (/speckit-plan command output)
├── research.md             # Phase 0 output
├── data-model.md           # Phase 1 output
├── quickstart.md           # Phase 1 output
├── contracts/
│   ├── perenual-images.md  # Provider image/license/page-URL contract extension
│   └── plant-imagery-ui.md # Design atoms, placement, fallbacks, credits
└── tasks.md                # Phase 2 output (/speckit-tasks command)
```

### Source Code (repository root)

```text
src/
├── data/
│   └── db.ts                     # EXTENDED: optional PerenualImage on species details
├── services/
│   ├── perenual-mapping.ts       # EXTENDED: validate/normalize default_image
│   ├── perenual-links.ts         # NEW: public species-page URL derivation
│   ├── perenual.ts               # UNCHANGED routes/transport (mapping feeds it)
│   └── enrichment.ts             # UNCHANGED snapshot write path (payload carries image)
├── design/
│   ├── atoms/
│   │   ├── PlantImage.tsx        # NEW: image with placeholder + error fallback
│   │   └── ExternalLink.tsx      # NEW: safe new-tab link
│   └── index.ts                  # EXPORTS the new atoms
├── components/
│   ├── plant-list/
│   │   └── PlantListScreen.tsx   # EXTENDED: join plants→species→snapshot; thumbnail
│   └── plant-detail/
│       ├── PlantDetailScreen.tsx # EXTENDED: identity-checked snapshot read
│       └── ScheduleCard.tsx      # EXTENDED: hero image + credit + provider link

tests/
├── unit/
│   ├── perenual-mapping.test.ts  # EXTENDED: image extraction/validation
│   └── perenual-links.test.ts    # NEW: page URL derivation
├── component/
│   ├── plant-list-images.test.tsx# NEW: thumbnails, placeholders, credit
│   ├── schedule-card.test.tsx    # EXTENDED: hero, credit, provider link, error
│   └── plant-detail-screen.test.tsx # EXTENDED: link/identity composition
└── contract/
    └── export.test.ts            # EXISTING: asserts snapshots stay out of backups
```

**Structure Decision**: Extend the existing single project. The provider image is
captured where provider data is already validated (adapter/mapping) and travels
inside the existing cached snapshot; screens read it through the existing
identity-checked snapshot helper. Rendering is two backward-compatible design
atoms, so the plants list and the leading card gain imagery without a parallel
styling path.

## Complexity Tracking

No constitutional violations or additional complexity require justification.
