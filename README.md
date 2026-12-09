# brunq · Plant Care (v1 MVP)

A personal plant-care web app: **add your plants, and the app decides how to
care for them.** Local-first, offline-capable, no accounts, no backend,
built with React.

This is the spec-kit MVP of feature `001-plant-care-app`. The full story —
constitution, spec, plan and task list — lives in
[`specs/001-plant-care-app/`](specs/001-plant-care-app/spec.md).

## What it does

- **Add a plant** by searching its species (50 common houseplants bundled
  offline, searchable by common and botanical name) and get a care plan
  (watering, fertilizing, repotting, humidity) instantly.
- **Overview** of everything due today, overdue, and upcoming — one action
  to complete a task; history is kept per plant.
- **Care information & tips** for each species with visible source
  attribution and fetched dates, cached for offline use.
- **Adjust per plant** — water less/more than the species default; only
  future occurrences change, history never does.
- **Single-shot reminders** (opt-in browser notifications, one per due task).
- **Export/import** the whole collection as a JSON backup file — portable
  across devices and future-proof for the planned Android version.

## Run it

```bash
npm install        # toolchain (Node ≥ 20)
npm run dev        # http://localhost:5173
npm test           # Vitest: unit + contract + component suites (TDD)
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint
npm run build      # production bundle + PWA service worker (dist/)
npm run preview    # serve the built bundle
```

## How it is built

| Layer | Choice |
|-------|--------|
| UI | React 18 + TypeScript (strict), **Material UI v9** behind an atomic design layer (`src/design/`: theme + atoms/molecules/organisms, one public surface, ESLint import gate), bundled Roboto, automatic light/dark via `prefers-color-scheme`, no state library (Dexie live queries are the state) |
| Data | IndexedDB via **Dexie 4** — local-first, no accounts, export/import as the portability bridge |
| Scheduling | Pure `src/domain/` module: `nextDue = (lastCompleted ?? addedAt) + interval`, constant intervals (no auto-seasonality in v1) |
| Plant knowledge | Bundled curated catalog (authoritative, offline) + attribution-carrying cache for future free-source adapters |
| PWA | `vite-plugin-pwa`: installable, offline app shell via service worker precache |
| Future Android | Same PWA packaged later (TWA/Bubblewrap or Capacitor — see research §R7); backup files carry the data across |
| Notifications | Web Notifications API behind a port; **Power Automate email-digest integration is designed and deferred** (needs a spec amendment for NFR-003 — see research §R6) |

## Development rules (constitution)

Tests are written **before** the implementation they cover (TDD is a
governance gate, not a preference). Domain logic is pure and free of I/O;
every cross-module interaction goes through documented contracts under
`specs/001-plant-care-app/contracts/`; failures are always visible, never
silently swallowed.
