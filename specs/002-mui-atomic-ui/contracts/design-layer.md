# Contract: Design Layer Public Surface

**Feature**: 002-mui-atomic-ui | **Status**: Active from first implementation task | **Consumers**: all screens under `src/components/`

## Purpose

One durable interface between the screens (pages) and the component library + theming system. Screens depend only on this contract; library internals stay replaceable behind it (constitution principle IV).

## Rule 1 — The public surface

`src/design/index.ts` is the **only** module screens may import from the design layer. Initial export list (data-model.md catalog):

```
theme-related: DesignProvider
organisms: Layout
molecules: Banner, ConfirmDialog, EmptyState, StatusPill, DeviceNotice
atoms: Button, TextField, Checkbox, Typography, Combobox, Card, Stack
```

Additions/removals to this list are contract changes (rule 4).

## Rule 2 — Import boundary (FR-010)

- Only files under `src/design/**` may import `@mui/*`, `@emotion/*`, `@fontsource/*`.
- No file outside `src/design/**` imports from any `src/design/*` submodule directly (only `src/design/index.ts`).
- **Enforcement**: ESLint `no-restricted-imports` with restricted patterns `@mui/**`, `@emotion/*`, `@fontsource/*`, and `**/design/*` (index excluded), configured for all files except `src/design/**`. The gate runs in `npm run lint` — a violation fails the build loop and is visible, per principle V.

## Rule 3 — Wrapper shape (YAGNI, principle III)

- A wrapper's prop type covers exactly the cases its screens use — no pass-through prop explosions, no speculative knobs.
- Props stay behavior-neutral: wrappers never catch errors silently, never alter data; MUI components are presentation-only (no new state).

## Rule 4 — Contract change procedure

New component or new import from `@mui/*`: (a) update this contract's export list, (b) write the failing suite in `tests/design/` first (FR-009), (c) implement the wrapper in `src/design/`, (d) `npm run lint` + `npm test` green. No other path grants a new library usage.

## Rule 5 — Theme contract

- `src/design/theme.ts` is the single source of visual values (FR-002): v1 palette light/dark verbatim per the data-model.md mapping; library-standard shapes/spacing/typography.
- `DesignProvider` is mounted once at `src/main.tsx` (wrapping `<App/>`); nested providers are not allowed.
- `tokens.css`/`app.css` rules are retired only after their replacement is verified by tests and the per-pass smoke run (FR-006).

## Rule 6 — Testing contract (FR-009, research §R7)

- Every public component has a suite in `tests/design/` written before its implementation.
- Suite rules: role/label/text queries only; portal-aware (Dialog/combobox → `document.body`); user-event for combobox open/selection; no class/Emotion assertions; focus and failure-visible behavior asserted on outcomes.

## Rule 7 — Parity contract (FR-005)

Migration must not change: routes and screen names; validation messages; export/import outcomes; confirm-dialog blocking semantics; visible error paths (Banner role="status"/"alert" usage, ErrorBoundary, seed-error fallback); accessibility announcements (aria-labels on actions).
