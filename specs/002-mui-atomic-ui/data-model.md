# Data Model: Material UI & Atomic Design UI Migration

**Feature**: 002-mui-atomic-ui | **Date**: 2026-12-09

## Persistent data

**None.** This feature changes no entities, no attributes, no schema. IndexedDB tables, the storage contract, and the export format are untouched — `specs/001-plant-care-app/contracts/storage-schema.md` and `contracts/export-format.md` remain authoritative. All "entities" below are UI-layer design artifacts.

## Design-layer component catalog

The catalog defines what `src/design/index.ts` (the single public surface, FR-010) exposes. Adding to it later is a contract change (see `contracts/design-layer.md` rule 4).

| Tier | Component (public name) | Wraps / replaces | Used by | Contract notes |
|---|---|---|---|---|
| organism | `Layout` | `components/shared/Layout.tsx` + app.css `.layout-*` | App root | app bar + bottom navigation + `ErrorBoundary` semantics preserved; `active` prop unchanged |
| organism | `ErrorBoundary` | `components/shared/ErrorBoundary.tsx` (analysis C1: moved into the design layer with `Layout`, whose fallback needs it; catalog added during US1) | `Layout` | class component; fallback = visible error banner + reload (principle V) |
| molecule | `Banner` | `shared/Banner.tsx` + `.banner*` classes | Settings, DeviceNotice, seed error, form errors | `kind: "error" \| "warning" \| "info"`, role preserved; children incl. action button |
| molecule | `ConfirmDialog` | `shared/ConfirmDialog.tsx` + `.dialog*` classes | Settings (×2), plant delete | portal (research §R7); blocking confirm, explicit cancel — FR-007 |
| molecule | `EmptyState` | `shared/EmptyState.tsx` | Overview, PlantList, PlantDetail | message/detail/optional action |
| molecule | `StatusPill` | `.badge-.badge-*` spans (raw, no component today) | Overview, PlantList | `state: "overdue" \| "due_today" \| "upcoming"`; **presentational (analysis C2): screens pass the v1 label via props (labels.ts stays the single text source); the pill owns tone via per-scheme `--brunq-soft-*`vars** |
| molecule | `DeviceNotice` | `shared/DeviceNotice.tsx` | Overview | dismissal per-browser flag logic unchanged |
| atom | `Button` | `.btn .btn-primary .btn-danger` | everywhere | variants; `type="submit"` case for forms |
| atom | `TextField` | `input` + `.field-label` | AddPlant form, species combobox | label, value, maxLength, error display |
| atom | `Checkbox` | `input[type=checkbox]` | Settings toggle | controlled + disabled + change |
| atom | `Typography` | `p.muted`, `.screen-title`, `.group-heading`, `.plant-card-title`, `.attribution` | everywhere | variants: screenTitle, groupHeading, cardTitle, muted, attribution |
| atom | `Combobox` | `SpeciesSearch.tsx` custom listbox (Clarifications Q2: library-standard combobox) | AddPlant (screen-local `SpeciesSearch.tsx` consumes it) | wraps the library combobox; portal + user-event rules per research §R7; result-set parity with v1 |
| atom | `Card` | `.card` class (legacy block styling) | AddPlant screen wrapper; Overview, PlantList (US3) | replaces the v1 bordered card block; soft shadow via theme elevation |
| atom | `Stack` | `.task-row`/`.row-actions`/`.history-item` flex layout + spacing | Overview, PlantDetail sections, Settings | flex layout primitive (direction/gap/wrap/justify/divider per v1 layout shapes, US4 contract change per design-layer.md Rule 4) |

Everything else (`data/`, `domain/`, `services/`, repositories, scheduler logic) is explicitly out of the catalog.

## Theme model (token → theme mapping)

`src/design/theme.ts` reproduces these values **verbatim** (FR-002); `tokens.css` is retired only after verification (FR-006).

| Tokens.css source | Theme slot (light) | Theme slot (dark) |
|---|---|---|
| `--c-primary` / `--c-primary-strong` | `palette.primary.main` #2f6f3e (+ `dark` #24572f) | primary.main #6fbf7d (+ dark #8fd49c) |
| `--c-danger` | `palette.error.main` #a33a2a | error.main #e28d7d |
| `--c-warn` | `palette.warning.main` #8a6d1f | warning.main #d9bd6c |
| `--c-info` | `palette.info.main` #31597a | info.main #7ba7cc |
| `--c-bg` / `--c-surface` | `palette.background.default` #f6f8f4 / `paper` #ffffff | default #17211a / paper #1f2b23 |
| `--c-text` / `--c-text-muted` | `palette.text.primary` #22331f / `secondary` #5d6b55 | primary #e8efe6 / secondary #9fb09a |
| `--c-border` | `palette.divider` #dfe7d8 | #37503c |
| `--c-primary-soft`, `--c-danger-soft`, `--c-warn-soft`, `--c-info-soft` | soft-tone slots (chips/banners/alerts light backgrounds) #e3efe2, #f6e3df, #f4ecd6, #e2ecf5 | #254030, #472420, #3d3320, #22323f |
| `--radius` (10px) / `--radius-sm` (6px) | `shape.borderRadius` 10 (pill components use 999) | same |
| `--space-1..6` (4/8/12/16/24/32px) | theme spacing unit multiples (`spacing(0.5..4)`) | same |
| `--shadow` | elevation/shadow for cards | #17211a-toned shadow |
| `--font` → Roboto (@fontsource, R4) | `typography` (library-standard, bundled) | same |

Color-scheme behavior: light and dark both defined; system `prefers-color-scheme` decides automatically; no persisted toggle (FR-003, R6).

## Migration state transitions (per legacy artifact)

Each artifact moves through: **active → replaced → deleted**, one pass at a time: `tokens.css` values → `theme.ts` (verified) → file deleted last; `.btn/.card/.badge-*/.banner*/.dialog*/search-results/form-grid/...` classes → wrappers → rule deleted only when zero screens use it (FR-006); `components/shared/*` files → `src/design/*` equivalents → originals deleted.
