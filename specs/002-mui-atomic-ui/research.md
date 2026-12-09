# Research: Material UI & Atomic Design UI Migration

**Feature**: 002-mui-atomic-ui | **Date**: 2026-12-09

## R1 — Component library & version

**Decision**: `@mui/material` **^9.6.0** (current stable line; verified 2026-12-09 via npm/GitHub releases).
**Rationale**: The product decision is fixed by the spec; v9 is the current major (v8 was skipped in MUI numbering; v10 exists only as `10.0.0-alpha.0`, not eligible). React 18 is a supported peer (`^17 || ^18 || ^19`) and MUI runs React 17/18 test suites nightly.
**Alternatives considered**: stay on custom CSS (rejected — the feature *is* the migration); v7 (my earlier sketch, superseded by the current stable v9 line); v10 alpha (pre-stable, rejected).

## R2 — React 18 compatibility (react-is) — AMENDED 2026-12-09

**Decision**: Use `@mui/material` v9.6.0's own declared `react-is@^19.3.0` — no pin, no npm overrides.
**Rationale**: The original note (pin `react-is` to `^18.3.1` via overrides per a published React-18 compatibility remark) was invalidated empirically during setup: a render smoke of MUI v9.6.0 under React 18.3.1 with `react-is@19.3.1` passes, `@mui/material` itself declares `react-is@^19.3.0` as its dependency, and the pin produced an unhealthy tree (MUI still resolving its nested `react-is@19`). The pin and overrides were removed; the tree dedupes cleanly to MUI's shipped configuration.
**Alternatives considered**: forcing the pin via scoped overrides (rejected — it fights MUI's declared dependency for no observed benefit); upgrading React to 19 (rejected — out of scope, behavior-risk for zero spec value).

## R3 — Styling runtime, Vite/jsdom integration

**Decision**: Official Emotion runtime (`@emotion/react`, `@emotion/styled`) — MUI's default; zero extra Vite config needed.
**Rationale**: jsdom has no CSS engine, so Emotion class hashes are meaningless in tests — the plan therefore forbids class-name assertions in all suites (research §R7). Production build is unaffected (standard MUI path, tree-shaken ESM).
**Alternatives considered**: Pigment CSS / tailwind-style zero-runtime (not the stable official path for v9 at decision time; rejected as unnecessary complexity).

## R4 — Typography & fonts (offline) — AMENDED during US1 (2026-12-09)

**Decision**: `@fontsource/roboto` woff2 files (latin subset only, weights 400/500/700 injected via `@font-face` in `src/design/ThemeProvider.tsx`); MUI theme keeps the library default `Roboto` typography.
**Rationale**: Palette-level migration (Clarifications Q1) chose library-standard typography; FR-004 requires local bundling — woff2 already precaches via the workbox glob. The initial generic `@fontsource/roboto/*.css` imports were amended: they bundle every unicode subset in both woff2 and woff (≈34 files, several hundred KB), blowing the FR-011 ceiling; latin-subset woff2-only injection keeps every supported browser covered at ≈65 KB. Weight 300 (MUI's lightest heading default) is dropped — v1 never used it; missing-weight fallback is the browser's nearest-weight synthesis.
**Alternatives considered**: Google Fonts CDN (rejected — FR-004); system-ui stack (rejected by clarification Q1); full fontsource CSS bundles (rejected — size ceiling).

## R5 — Icons

**Decision**: No icon dependency. 
**Rationale**: Full inventory of screens/components (Layout, Overview, PlantList, AddPlant, PlantDetail+sections, Settings) shows zero icon usage. YAGNI: add `@mui/icons-material` only if implementation reveals a need, via a contract change (see design-layer contract rule 4). `SvgIcon` is available inside `src/design/` without a package.
**Alternatives considered**: install `@mui/icons-material` "just in case" (rejected — tree-shaken but still needless).

## R6 — Theming & automatic dark mode

**Decision**: One `createTheme` in `src/design/theme.ts` with `colorSchemes` for light and dark built from the v1 token values verbatim (`tokens.css`); the provider opts into the system-following behavior MUI provides for `prefers-color-scheme` (no manual toggle — FR-003), plus `cssVariables` mode so palette values resolve through CSS variables.
**Rationale**: Matches FR-002 (single theme source; v1 palette verbatim) and FR-006 (tokens.css retired only after this mapping is verified — mapping table lives in data-model.md). The exact v9 API shape (provider props) is an implementation detail read from v9 docs at build time; the observable contract is: no toggle, live switch ≤ 1 s, no wrong-colored flash (SC-005).
**Alternatives considered**: manual toggle + persisted choice (rejected — spec fixes automatic only); duplicating tokens into ad-hoc CSS (rejected — defeats FR-002).

## R7 — Portal-aware testing rules (component suites)

**Decision**: Hard rules for all `tests/design/` and migrated `tests/component/` suites:
1. Query by accessible role/label/text (`screen.getByRole/getByLabelText/getByText`) — never by Emotion/CSS class (jsdom has no style engine).
2. MUI `Dialog` (ConfirmDialog) and the species combobox (clarification Q2) render through portals to `document.body` — Testing Library's default `screen.*` queries cover them; do not use `getByRole(..., {within: view})` assumptions or lookups scoped to `#root`.
3. MUI combobox/select opens on pointer-press/keyboard events — drive with `@testing-library/user-event`'s pointer/keyboard APIs, not `click` alone.
4. Focus/a11y behavior is asserted on outcome (visible focus ownership, aria attributes), not on implementation classes.
**Rationale**: These are the standard MUI + Testing Library patterns; they keep every existing suite valid under selector-only adaptation and satisfy FR-009/FR-012.

## R8 — Bundle accounting

**Decision**: Baseline = **385 KB** raw bytes of `dist/` contents, measured 2026-12-09 (`du -sh dist`; JS+CSS ≈ 359 KB). Ceiling = **771 KB** (2×, FR-011). `dist/` raw-bytes sum is the accounting method for all measurements. Measure after each migration pass; record the final measured delta in plan.md §Bundle Delta and SC-003 verification.
**Rationale**: Same-method-before/after accounting is honest and cheap; `vite-plugin-pwa` precache sizes follow the same glob so dev/production parity holds.

## Deferred (plan-level, resolved in tasks)

Package JSON edits and exact install commands (R1/R2/R4), per-screen migration order mechanics, and the ESLint rule wiring (defined at contract level in `contracts/design-layer.md`) — these are task-level execution details, not open research questions.
