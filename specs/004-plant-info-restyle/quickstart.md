# Quickstart: Plant Info Page Restyle

Feature: [plan.md](./plan.md) · Validation for the restyled plant detail page.
Prerequisite: the working tree carries feature 003's committed state plus its
follow-up changes and `npm install` has been run.

## 1. Automated verification (primary)

```powershell
npm test              # full Vitest suite — existing tests must pass unchanged in behavior
npm run typecheck     # strict gates
npm run lint
npm run build
```

The restyle's own failures-first tests live in `tests/component/` (added by the
task phase) and must fail before the components change. Reference points:

- Leading card identity + schedule rows + per-type date colors → `contracts/plant-detail-ui.md` §2
- Action rail naming/busy/failure semantics → `contracts/plant-detail-ui.md` §2 (Action rail)
- Design atoms and color mapping → `contracts/design-layer.md`
- Due-state vocabulary and write path → `data-model.md`

## 2. Manual journey (run once per release)

Start with `npm run dev`, open `#/plant/:id` for a plant that has at least two
activities (add fertilizing via "Adjust plan" if needed).

1. **Leading card**: the plant's name is the card heading with the species'
   botanical name beneath it (linked species) or no scientific line (unknown
   species); `Location` shows as muted text when set. The page's opening element
   is this card — no duplicate page-level title above it.
2. **Schedule colors**: each activity shows a row with status pill, label,
   interval/last-completed text, and a next-date whose color follows the mapping
   (watering blue / fertilizing amber / humidity green / repotting gray) and is
   consistent across the card.
3. **Overdue emphasis** — create an overdue row for the manual check by editing
   the plant's activity record in IndexedDB (DevTools → Application → IndexedDB →
   the app database → plants) so `nextDueAt` is in the past, then reload: the
   row's pill reads "Overdue" and the row stands out without needing the date
   color to say so. (Not required — component tests construct overdue fixtures
   directly; this is only for eyeballing.)
4. **One-tap completion**: tap a circular edge button on the schedule card. That
   activity's date advances, other rows are unchanged, a history entry with
   today's date appears at the bottom of the page, and no interval changes.
5. **Failure path**: while DevTools is disconnected from the database it is hard
   to force a write failure manually — this path is covered by the component
   test (rejected repository promise → visible message, pre-tap dates kept,
   retry possible). Manual check optional.
6. **Both schemes**: toggle the OS/app dark mode (devtools rendering emulation
   works): the card, all text, dates, pills, and buttons stay legible in light
   and dark, with no fixed-dark styling and no photo background anywhere.
7. **Regression walk**: edit (name/location), delete (confirmation dialog →
   returns to plant list), adjust an interval (1–365 validation), add a missing
   activity (anchored at today), care-information sections in their visible
   states (bundled advice; Perenual off / no match / needs selection / cached /
   refresh failure — with enrichment enabled in Settings if configured), history
   (entries with the follow-up's explicit edit/delete corrections). Each behaves
   exactly as before, except the entry corrections added by the follow-up.
8. **Entry corrections** (follow-up): open **Edit** on a watering or fertilizing
   row on the leading card; change the interval, next-due date, and last-completed
   date; Save. The row updates, other activities are unchanged, and invalid
   intervals/dates (`0`, `366`, `2026-02-30`) keep Save disabled. In History, edit
   an entry's completion date and note, then delete an entry through the
   confirmation dialog; a canceled delete removes nothing.
9. **Offline**: with the network disabled, the card renders from local data and
   one-tap completion still records (local-first); existing offline banners for
   enrichment content still appear when enabled.

## 3. Exit criteria

- All automated commands green; the new component tests cover every FR
  (identity variants, per-type colors, emphasis, rail naming/busy/failure, and
  the follow-up entry corrections with validation and visible failures).
- The manual journey above has been walked once with no behavior drift found in
  step 7.
