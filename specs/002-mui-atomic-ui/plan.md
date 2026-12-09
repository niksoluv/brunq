# Implementation Plan: Material UI & Atomic Design UI Migration

**Branch**: `002-mui-atomic-ui` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/002-mui-atomic-ui/spec.md`

## Summary

Replace the hand-rolled CSS component styling (`.btn/.card/.badge-*`, dialog, banner classes in `tokens.css`/`app.css`) with a themed **Material UI** component system, organized as atomic design on one public surface (`src/design/index.ts`) consumed by the unchanged five screens. Palette-level fidelity (clarification Q1): v1 colors and light/dark schemes carried over verbatim, library-standard shapes/spacing/typography. Zero behavior change (FR-005); each new wrapper is test-first (FR-009); ESLint import-boundary gate enforces the design-layer contract (FR-010); asset ceiling 771 KB (FR-011).

## Technical Context

**Language/Version**: TypeScript 5.7 (strict), React 18.3.1, Vite 6, Node ≥ 20 — unchanged

**Primary Dependencies** (each named with the problem it solves, per constitution):

| Dependency | Problem it solves |
|---|---|
| `@mui/material` ^9.6.0 with its declared `react-is@^19.3.0` | The feature's core product decision (spec FR-001/FR-002): mature component system with theming, dark-scheme support, keyboard/a11y behavior; react-is pin **not** added — MUI's shipped configuration verified safe under React 18.3.1 by render smoke (research §R2, amended) |
| `@emotion/react`, `@emotion/styled` | Required styling runtime of `@mui/material` (official peer dependencies) |
| `@fontsource/roboto` | Library-standard typography bundled locally (FR-004: zero CDNs); woff2 already in the PWA precache glob |

Deliberately **not** added: icon package — the inventory shows no icon usage in any screen (YAGNI); MUI's `SvgIcon` inside `src/design/` covers any future need (research §R5).

**Storage**: N/A — Dexie 4 / IndexedDB untouched; `specs/001-plant-care-app/contracts/storage-schema.md` remains authoritative.

**Testing**: Vitest 2 + Testing Library (jsdom, fake-indexeddb) — component suites per screen exist and must keep passing; new suite `tests/design/` covers every wrapper before its implementation (Red-Green per pass). Portal rule: Dialog and the species combobox render through portals → assert by role/text from `screen.*`, never by Emotion class names (research §R7).

**Target Platform**: Browser PWA (installable, offline app shell), portrait phone → desktop — unchanged

**Performance Goals**: Total delivered assets ≤ **771 KB** hard ceiling (2× the 385 KB v1 baseline; SC-003); actual delta recorded in §Bundle Delta below

**Constraints**: zero behavior change (FR-005); offline asset bundling (FR-004); dark mode automatic via `prefers-color-scheme` (FR-003); screens consume UI only through `src/design/index.ts` (FR-010); legacy CSS deleted per pass (FR-006)

**Scale/Scope**: 5 screens; 4 shared components + `Layout` rebuilt as molecules/organisms; ~12–15 thin atom/molecule wrappers — nothing else

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|---|---|---|
| I. Spec-Driven | Spec 002 written, clarified (3 Qs), plan + design artifacts follow | ✅ PASS |
| II. Test-First (NON-NEGOTIABLE) | Tasks ordered Red-Green: each `tests/design/*` suite written and failing before its wrapper exists; per-pass gate: `npm test` fully green before next pass; portal-aware test rules fixed in research §R7 | ✅ PASS |
| III. Simplicity (YAGNI) | Dependencies justified in table above; no icon package; no new state library; wrappers wrap only what screens use; single source tree (no extra package/project) | ✅ PASS |
| IV. Modular by Contract | Design-layer contract documented in `contracts/design-layer.md` (public surface, import-boundary rule, theme contract); integration coverage: ESLint boundary gate + `tests/design/` suites + all existing component suites | ✅ PASS |
| V. Observable Failures | `Banner`, `ConfirmDialog`, `ErrorBoundary`, seed-error path keep current messages/behavior; MUI dialogs/alerts must not swallow errors — parity asserted in component suites (FR-008/FR-007) | ✅ PASS |

**Post-design re-check (after Phase 1)**: PASS — design artifacts introduce no violations; Complexity Tracking not needed.

## Project Structure

### Documentation (this feature)

```text
specs/002-mui-atomic-ui/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R8
├── data-model.md        # Phase 1: component catalog + token→theme mapping
├── contracts/
│   └── design-layer.md  # Phase 1: design-layer public-surface contract + gate
├── quickstart.md        # Phase 1: validation guide
└── tasks.md             # Phase 2 output (/speckit-tasks) — not created here
```

### Source Code (repository root)

```text
src/
├── design/                  # NEW — the design layer (single public surface)
│   ├── index.ts             # The ONLY public surface (FR-010): re-exports what screens use
│   ├── theme.ts             # createTheme: v1 palette light+dark verbatim, library-standard shapes/typography
│   ├── ThemeProvider.tsx    # App-root provider + CssBaseline + bundled font imports
│   ├── atoms/               # Button, TextField, Checkbox, Typography (title/heading/muted variants)
│   ├── molecules/           # Banner, ConfirmDialog, EmptyState, StatusPill, DeviceNotice
│   └── organisms/           # Layout (AppBar + bottom navigation + ErrorBoundary)
├── components/              # Screens/pages — paths, names, routes UNCHANGED
│   ├── add-plant/           # consumes SearchSpecies (screen-local) + atoms
│   ├── overview/ ├── plant-list/ ├── plant-detail/ ├── settings/
│   └── shared/              # LEGACY staging area — files migrate into src/design/, deleted per pass
├── data/ ├── domain/ ├── services/  # UNTOUCHED
├── styles/
│   ├── tokens.css           # retired at completion, after data-model.md mapping is verified (FR-006)
│   └── app.css              # shrinks per pass; deleted at completion
└── main.tsx                 # wraps <App/> in ThemeProvider

tests/
├── design/                  # NEW — one suite per wrapper, written FIRST (FR-009)
├── component/               # existing per-screen suites — keep passing, selector-only adaptations
├── contract/ └── unit/      # untouched
```

**Structure Decision**: Extend the existing single-project layout with one new source folder `src/design/` — no additional package (constitution: fewer than 3 projects). Screens stay where they are as the "pages" tier; the design layer is the only author of MUI usage (ESLint-enforced).

## Bundle Delta (measured at completion, 2026-12-09)

- **Baseline** (2026-12-09, pre-migration): **385 KB** raw `dist/` bytes (`du -sh dist`; JS+CSS ≈ 359 KB)
- **After migration**: **731 KB** raw `dist/` bytes; PWA precache 13 entries = 714.33 KiB (fonts incl. 3 latin-subset woff2)
- **Hard ceiling**: 771 KB (FR-011 / SC-003) — **met**, ~40 KB margin. Delta +90% driven by: single-chunk JS (React + MUI core + Emotion + Dexie + app, minified ~500 KB, gzip ≈ 140–150 KB on the wire) and library-standard bundled typography (~65 KB, research §R4). Interim peaks were caught and fixed during the passes (generic fontsource CSS imports would have blown the ceiling; latin-only woff2 scope per amended §R4).
- **Noted for the future** (no action taken — YAGNI): code-splitting the MUI chunk (`manualChunks`) and lazy routes would drop the initial payload further if a later feature needs it.

## Toolchain versions (installed 2026-12-09)

`@mui/material` 9.6.0 · `@emotion/react` 11.14.0 · `@emotion/styled` 11.14.1 · `@fontsource/roboto` 5.3.1 · React 18.3.1 / react-dom 18.3.1 (unchanged) — `react-is` resolves as MUI's own declared `19.3.1` (§R2 amended). Pre-existing, unrelated audit/engine notices from the Node toolchain are tracked outside this feature.
