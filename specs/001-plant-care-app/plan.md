# Implementation Plan: Smart Plant Care MVP

**Branch**: `001-plant-care-app` | **Date**: 2026-12-08 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-plant-care-app/spec.md`

**Owner constraints carried into this plan**: the UI MUST be React; Power
Automate was raised as a *possible* email/notification channel — assessed in
[research.md](./research.md) (§R6): feasible as an email transport follow-up,
not compatible with the local-first scheduler in v1.

## Summary

A personal plant-care web app. The user adds plants by naming their species
from a searchable bundled catalog; the app derives a per-plant care plan
(watering, fertilizing, repotting, humidity) from species knowledge, tracks
completions on one constant interval per activity, and surfaces
due-today/overdue work across all plants. Species care information and tips
come from the bundled catalog plus attributed, cached info from free public
sources. All data lives on-device (IndexedDB) with export/import; the app is
a React SPA/PWA that works offline and is packaging-ready for the later
Android APK via the PWA/TWA path.

## Technical Context

**Language/Version**: TypeScript 5.x (strict), React 18, Node.js ≥ 20 LTS,
npm

**Primary Dependencies**: react + react-dom (owner constraint), Dexie 4 +
dexie-react-hooks (local-first store and live queries), date-fns (calendar
arithmetic), Vite (build), vite-plugin-pwa (manifest + service worker),
Vitest + @testing-library/react (testing)

**Storage**: IndexedDB via Dexie 4; no backend, no server-side database

**Testing**: Vitest — unit tests for pure domain logic and contract tests for
storage/export; component tests with Testing Library. TDD is enforced for
`domain/` and contract tests per Constitution principle II
(Non-Negotiable).

**Target Platform**: Current-generation desktop and mobile browsers; PWA
(installable, offline-capable); future Android delivery via the same PWA
(TWA/Bubblewrap or Capacitor wrapper — decision deferred to the Android
feature)

**Project Type**: Single web app (SPA), statically hosted

**Performance Goals**: < 2 s cold start on a mid-range mobile device; care
plan visible < 5 s after adding a plant (SC-002); app usable offline within
10 s (SC-007)

**Constraints**: local-first, no accounts, no backend, no paid services
(NFR-002/003); notifications best-effort and single-shot (FR-016); all
failure states visible, none silent (constitution principle V)

**Scale/Scope**: single user; 50-species seed catalog; dozens of plants,
thousands of log records — well within IndexedDB

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status (initial) | Status (post-design) |
|-----------|-------|------------------|----------------------|
| I. Spec-Driven | Spec exists and is clarified; plan generated from it | ✅ | ✅ |
| II. Test-First (NON-NEGOTIABLE) | `domain/` and contract tests are written first (red-green-refactor); component tests accompany UI | ✅ | ✅ |
| III. Simplicity (YAGNI) | One project, one repo. 5 runtime deps, each with a job: react/react-dom (constraint), dexie+dexie-react-hooks (persistent reactive store), date-fns (TZ-safe arithmetic). No state-management, styling, or HTTP framework — not needed | ✅ | ✅ |
| IV. Modular by Contract | Pure `domain/` module; explicit ports: storage (Dexie repositories), export format, enrichment, notification channels — all documented in `contracts/` | ✅ | ✅ |
| V. Observable Failures | Error boundary, explicit error/empty/loading states, no silent catch (ESLint `no-empty` on catch), refresh-failure banner (FR-010) | ✅ | ✅ |
| Quality Standards | Every dependency justified above; no secrets in repo (any optional API key lives only in local app settings); user-facing text part of done | ✅ | ✅ |

Post-design re-check performed after Phase 1: no violations introduced; the
no-task-tables decision (derived, not stored, task records) removes state
rather than adding it.

## Project Structure

### Documentation (this feature)

```text
specs/001-plant-care-app/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
│   ├── storage-schema.md
│   ├── domain-api.md
│   └── export-format.md
├── checklists/
│   └── requirements.md  # Spec quality checklist
├── spec.md
└── tasks.md             # Phase 2 output (/speckit-tasks — NOT this command)
```

### Source Code (repository root)

```text
index.html
package.json
vite.config.ts
tsconfig.json
eslint.config.js
src/
├── main.tsx
├── App.tsx
├── domain/                  # Pure logic, no I/O (TDD focus)
│   ├── types.ts
│   ├── schedule.ts          # interval math, due/overdue
│   ├── carePlan.ts          # plan derivation from species baseline
│   └── search.ts            # species name matching
├── data/
│   ├── db.ts                # Dexie schema (contracts/storage-schema.md)
│   ├── repositories.ts      # typed access layer
│   ├── export.ts            # contracts/export-format.md
│   └── seed/
│       └── species.json     # 50-species bundled catalog
├── services/
│   ├── notification.ts      # NotificationPort (web impl)
│   ├── enrichment.ts        # CareInfoPort (bundled + optional free source)
│   └── settings.ts
├── components/
│   ├── overview/            # due-today / overdue / upcoming
│   ├── plant-list/
│   ├── plant-detail/        # plan, history, tips
│   ├── add-plant/           # species search, details
│   └── shared/              # error boundary, banners, confirm dialogs
└── styles/
    └── tokens.css           # design tokens, light/dark
tests/
├── unit/                    # domain logic (written first, per principle II)
├── contract/                # export format, Dexie repositories
└── component/               # React components (Testing Library)
```

**Structure Decision**: Option 1, single web project — no backend exists, so
the web+backend split is unused. `domain/` is deliberately free of I/O and
Dexie so the scheduling rules are testable in isolation; every cross-module
interaction runs through the ports documented in `contracts/`.

## Complexity Tracking

No violations to justify: single project, five runtime dependencies, no
stored task lifecycle, no repositories beyond the one access layer.
