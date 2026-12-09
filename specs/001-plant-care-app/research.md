# Research: Smart Plant Care MVP

**Feature**: `001-plant-care-app` | **Date**: 2026-12-08 | **Input**: open
questions from plan.md Technical Context + owner input ("use react",
"possibly Power Automate for emails/notifications")

Every unknown below is resolved. No NEEDS CLARIFICATION remains.

## R1. UI framework & build tooling

- **Decision**: React 18 + TypeScript (strict) + Vite 6.
- **Rationale**: React is an owner constraint (spec Clarifications). Vite is
  the lowest-friction dev/build path for a React SPA and produces a static
  bundle that can be served from any free static host — required by
  local-first/no-backend. TypeScript is mandatory to keep the domain and
  contracts checkable.
- **Alternatives considered**:
  - *Create React App* — deprecated toolchain, slower builds: rejected.
  - *Next.js* — adds a server/SSR dimension the app does not need
    (no backend, no SEO target): rejected.
  - *Angular/Vue* — contradict the owner's React constraint: rejected.

## R2. Local-first storage

- **Decision**: IndexedDB via **Dexie 4 + dexie-react-hooks**.
- **Rationale**: FR-014 requires persistence without accounts on the user's
  device. IndexedDB gives the volume headroom (thousands of log records) and
  structured queries that localStorage cannot (≈5 MB string cap, no
  indexing). `useLiveQuery` binds React views directly to DB state and
  removes an entire class of manual cache-invalidation bugs — this replaces
  state-management libraries.
- **Alternatives considered**:
  - *localStorage* — fine for <100 plants but degrades with history logs,
    no indexes: rejected.
  - *Raw IndexedDB API* — verbose, transaction footguns: replaced by Dexie.
  - *SQLite/WASM* — real power, but adds complexity and tooling beyond the
    MVP's data volume: rejected (YAGNI).
  - *Zustand/Redux + persistence plugin* — a cache layer above a database
    we already query reactively: rejected as redundant.

## R3. Date & scheduling arithmetic

- **Decision**: `date-fns` pure functions everywhere dates matter;
  all recurrence uses **calendar days with local timezone** and one constant
  interval per activity (spec FR-004/Q1).
- **Rationale**: The due-date rule is simple: `nextDue = (lastCompletedAt ??
  addedAt) + intervalDays` at date granularity. date-fns addDays/format/
  startOfDay keep this TZ-safe and tree-shakeable. Interval comparisons are
  made on local dates, not timestamps, so a plant watered "yesterday
  evening" reads as watered today.
- **Alternatives considered**:
  - *Native Date math* — DST bugs, easy to get wrong: rejected.
  - *luxon / dayjs* — valid but no advantage over date-fns here: rejected
    (fewer deps wins, principle III).
  - *Cron-style library* — over-modeling; no job scheduler exists in v1:
    rejected.

## R4. Species catalog strategy

- **Decision**: A **bundled, curated JSON catalog** of the 50 most common
  houseplant species is the authoritative baseline (FR-001/FR-003, works
  offline). Free public sources are **enrichment only**: fetched at
  plant-detail view, cached with attribution and fetch date (FR-008/009/
  010). The Perenual free tier (community plan: free key, ~500 requests/day)
  is the designated enrichment adapter; OpenFarm (free, CC-BY, no key) is
  the fallback candidate. Any adapter works behind the `CareInfoPort`
  interface; shipped default can be enrichment-off with zero breakage.
- **Rationale**: Internet-only species knowledge would break FR-014's
  offline expectations (SC-007) and tie core planning to third-party
  availability; the catalog is small enough to curate once and the app must
  remain usable with zero network, zero keys.
- **Alternatives considered**:
  - *Fetch-only species knowledge* — offline failure, keys in repo risk:
    rejected for the core; kept for enrichment.
  - *Paid API* — forbidden in v1 (NFR-002): rejected.
  - *Image recognition / GBIF taxonomic services* — out of scope per spec
    (no image identification): rejected.

## R5. Testing approach (Constitution principle II)

- **Decision**: Vitest for unit + contract tests; Testing Library for
  React components; jsdom as the test DOM. The pure `domain/` module and
  `contracts/` (export format, storage schema) are **test-first**:
  failing tests exist before implementation (red-green-refactor).
- **Rationale**: The scheduling math, export/import, and repository
  contracts carry the product's correctness; component tests cover the four
  user journeys at the click-and-see level. This is the smallest suite that
  makes TDD real rather than ceremonial.
- **Alternatives considered**:
  - *Playwright e2e* — valuable smoke layer but heavy for the MVP; deferred
    as a follow-up task, not a v1 gate: rejected for now.
  - *Jest* — slower TS/ESM setup than Vitest: rejected.
  - *Storybook* — good for component library work; redundant here: rejected.

## R6. Notifications & the Power Automate question

Owner input asked whether **Power Automate** could handle emails/
notifications. Assessment:

- **Decision (v1)**: In-app + Web Notifications API for due-task reminders,
  single-shot per due activity (FR-016), behind a `NotificationPort`
  interface. Delivery happens while the app is open or the PWA is running;
  the app remains fully usable by opening it (scheduling never depends on
  notifications — spec edge case).
- **Power Automate analysis** (recorded for the owner):
  1. *As an email transport* — the app composes a due/overdue digest and
     POSTs it to a Power Automate flow's HTTP-trigger URL; the flow sends
     the email to the owner via their Outlook connection. **Feasible and
     cheap**, opt-in, no backend: viable as a follow-up feature. Caveat:
     the digest can only be sent while the app is running (tab open), so a
     Power Automate *scheduled* flow still cannot read the app's data —
     see (2).
  2. *As an independent cloud scheduler* (daily email with no tab open) —
     requires the flow to query the plant data over HTTP, i.e. a reachable
     backend. **Not compatible with the local-first/no-backend v1
     design**; naturally revisited together with the Android/cloud-sync
     era.
  3. *Data governance note*: sending digests to Power Automate shares plant
     names/tasks with a third party (Microsoft). NFR-003 permits data
     leaves only to the public plant-info sources, so the email-digest
     channel needs an explicit spec amendment when it is built — never
     silently enabled.
- **Rationale**: Keep v1 honest to the spec; expose one stable port
  (`NotificationPort`) so the follow-up channel plugs in without redesign,
  matching constitution principle IV.
- **Alternatives considered**:
  - *Web Push with a push service* — needs a server to request pushes:
    rejected for v1 (no backend).
  - *Power Automate flow triggered directly in v1* — blocked by (1)/(2)
    above and by the NFR-003 amendment requirement: deferred.
  - *Email via SMTP from client* — impossible from browser alone:
    rejected.

## R7. PWA & the future Android APK

- **Decision**: Ship v1 as an installable PWA (manifest + service worker via
  `vite-plugin-pwa`, workbox precache of the app shell). The Android APK
  later is produced by wrapping **this same PWA** — first choice
  TWA/Bubblewrap (Play Store + sideloaded APK), second choice Capacitor
  (WebView container; better when native features like reliable background
  notifications arrive). This is recorded as the packaging path; the Android
  feature will make the final call with its own spec.
- **Rationale**: Satisfies NFR-001 ("later Android without discarding the
  app") and SC-007 (offline) with one codebase; PWA is the packaging input
  for both TWA and Capacitor.
- **Alternatives considered**:
  - *Capacitor from day 1* — prematurely couples the web MVP to mobile tooling:
    deferred.
  - *React Native* — a second UI layer; the owner's constraint was React
    (web), and a PWA/TWA path reuses 100% of v1: rejected for the Android
    path (revisit only if native sensor/camera features are ever required).

## R8. Hosting

- **Decision**: Static hosting of the built bundle (GitHub Pages,
  Cloudflare Pages, Netlify — all free options). Exact choice is a
  deployment task decision, not architectural.
- **Rationale**: SPA with zero server code. HTTPS is required for
  notifications and PWA install — all three provide it by default.
- **Alternatives considered**: any dynamic hosting (surplus), self-hosting
  (unnecessary): rejected.

## R9. Styling

- **Decision**: Plain CSS with design tokens (custom properties) in
  `styles/tokens.css`; no CSS framework.
- **Rationale**: A four-screen personal app with coherent tokens needs no
  framework; zero build/deps keeps the surface small (principle III).
- **Alternatives considered**: Tailwind (excellent DX, still one more
  toolchain for marginal gain at this size): rejected; CSS-in-JS (runtime
  cost, no benefit here): rejected.

## R10. Export/backup format

- **Decision**: Single JSON document, schema documented in
  [contracts/export-format.md](contracts/export-format.md). Import replaces
  data after explicit confirmation and schema validation.
- **Rationale**: Human-readable, diffable, portable across the web→Android
  transition (FR-013) without inventing a binary format.
- **Alternatives considered**: CSV (lossy for nested plan/history), zip w/
  multiple files (no benefit at this size): rejected.

## Summary of deferred items (explicitly out of v1)

- Power Automate email-digest channel (needs spec amendment for NFR-003;
  design seam exists via `NotificationPort`).
- Playwright smoke suite.
- Enrichment adapters beyond the bundled catalog (interface ready; Perenual
  adapter is the first candidate task after MVP).
- Android packaging (its own feature; PWA is the prepared input).
- Any backend/cloud sync (belongs to the Android era).
