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
- **A plant's own page** opens with a leading card pairing its identity with
  the care schedule: each activity is a row whose next-due date is color-coded
  by type (overdue/due-today emphasis keeps a text pill), and a circular icon
  button beside each row completes that activity in one tap — the same record
  and history entry the Overview flow writes.
- **Care information & tips** for each species with visible source
  attribution and fetched dates, cached for offline use.
- **Adjust per plant** — water less/more than the species default; only
  future occurrences change, history never does.
- **Single-shot reminders** (opt-in browser notifications, one per due task).
- **Export/import** the whole collection as a JSON backup file — portable
  across devices and future-proof for the planned Android version.
- **Optional Perenual enrichment** (see below): richer, attributed species
  details and care guides on top of the bundled catalog.

## Optional Perenual enrichment (feature 003)

The app can optionally enrich its bundled care advice with species details
and care-guide sections from [Perenual](https://www.perenual.com/). This is
**entirely optional** — without it, everything above works exactly the same.

### Setup, and the personal-key warning

- You enter **your own personal Perenual API key** in Settings → "Perenual
  enrichment". The app connects only after the key passes validation.
- The key is stored **only on this device** in the app's own local database.
  It is transmitted **only directly to perenual.com** (as part of the
  documented key query parameter on species/guide requests) and **never** in
  backups, exports, logs, error messages, or the UI after saving (entry is
  masked; a saved key is never shown again).
- Treat it like any personal secret: it lives in your browser profile, so
  keep the key personal, and remove it in Settings ("Remove credential") if
  you stop using enrichment. Disabling enrichment or removing the credential
  stops all external requests while your cached content and plants remain.
- Requests carry only species names, identifiers, and search terms — never
  your plant nicknames, locations, schedules, or history.

### What enrichment covers (and what it does not)

- Species overview fields and care-guide **sections in plain text**, shown
  beside the bundled advice with source, public provider link, and the
  original retrieval time.
- **Plant photos and provider links** (feature 005): a confirmed match's
  cached Perenual photo appears as a thumbnail on the plants page and as a
  hero image on the plant's info page, with a visible `Photo: Perenual` credit
  and the license name/link whenever the provider supplies one. The info page
  also offers a `View on Perenual` link to the public species page, opened in
  a new tab. Images are read only from already-cached, identity-checked
  provider content (no provider API request on render), remain excluded from backups, and
  fall back to a neutral "no photo" placeholder when missing or broken.
- **No FAQ, no pest/disease databases, no photo identification**
  — these are deliberately out of scope and are not planned.
- Bundled species are matched to Perenual by botanical identity; an exact
  unambiguous match is applied automatically, several possible matches are
  offered as a picker whose choice is remembered, and a no-match keeps the
  bundled advice.

### Offline, caching, and failures

- Retrieved content is cached per species and **reused offline without new
  requests** — cache reads are never gated, so cached content stays readable
  while enrichment is off, the credential is missing, the quota is used up,
  or the device is offline.
- **Refreshing is explicit** (a button). A failed refresh never overwrites
  your last good snapshot; its original retrieval timestamp is kept.
- A rejected credential, denied plan access, or an exhausted quota becomes a
  **persistent block**: automatic requests stop until you explicitly
  reconnect or retry, so there is no background retry loop.

### Quota and eligibility limits

Perenual applies its own account-tier rules, species eligibility and request
quotas; the app reports these as specific, separate states and protects your
quota (single-flight lookups, no automatic retries). Which species and guide
content your plan can actually access depends on your account and is
verified only when you enable enrichment with your own credential.

### Backups with external species (backup v2)

- Exported backups are **version 2**: they additionally include the minimal
  definitions (identity, baseline, origin, source note) of the external-only
  species actually referenced by exported plants — never cached provider
  content, match candidates, connection state, or credentials (settings stay
  local).
- Importing a **v2** backup restores those external species and their plants
  (identity intact, schedules recomputed with the existing rules; content
  re-downloads only after the new device's own credential is set up).
- Older **v1 backups still import** unchanged (they never carried external
  species; any previously stored external-only species set is removed).
  New exports are always version 2.

### Privacy and diagnostics

Every Perenual operation records a sanitized, fixed-field event (operation,
outcome, time, safe identity/error code, next action). These diagnostics
never contain the credential, request URLs, raw provider responses, your
search text, or plant data.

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
