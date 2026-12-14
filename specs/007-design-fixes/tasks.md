---
description: "Task list for 007-design-fixes"
---

# Tasks: Design fixes

**Input**: `design-review/findings.md` and `design-review/recommendations.md`
(untracked report folder; the backlog lives here so neither repo nor fix
progress depends on it). Each item cites its UX finding.

**Rules**: Every production change is preceded by failing component/unit tests
observed first (RED), then GREEN; the full suite plus `typecheck` and `lint`
must pass before any task is called complete. The 6 intentional 006 RED guard
tests (perenual adapter/mapping, paused T013→T014) are excluded from the
"full suite green" claim while 006 stays paused.

## Phase 1 — Restore trust and primary-flow reliability

- [x] T001 UX-01 My plants renders the joined species label; plant-list
  regression test proves known / unknown / missing-catalog identities stay
  distinct. Committed in 994a6c5.
- [x] T002 UX-02 + UX-08 Today rebuilt: Overdue → Due today → Next 7 days →
  collapsed Later → Completed today; two-scan-row task cards (identity first,
  then status/date/action); mobile dates stay on one line. Committed in 994a6c5.
- [x] T003 UX-05 Activity-specific interval bounds (MAX_INTERVAL_DAYS):
  generated repotting baselines (180–730) survive the Adjust plan validation;
  manual entry bounds error text states the per-activity maximum.
  Committed in 994a6c5.
- [x] T004 UX-06 Today completion rows: busy state blocks duplicate writes,
  inline failure message with retry, no console-only error. Committed in 994a6c5.
- [x] T005 UX-12 Plant detail belongs to the collection: "← My plants"
  breadcrumb (NavLink atom) and `aria-current` moves to My plants for
  `#/plant/:id`. Committed in 994a6c5.
- [x] T006 UX-16 Status pill wrapped in a div — no `validateDOMNesting`
  warning on My plants. Committed in 994a6c5.

## Phase 2 — Make actions understandable and recoverable

- [x] T007 UX-03 + UX-07 Completion feedback and recovery loop. RED first:
  - unit tests: `undoCompleteActivity` restores `lastCompletedAt` to the
    previous completion (or null) and recomputes `nextDueAt` from the CURRENT
    interval for both anchor shapes.
  - contract tests (storage): `undoCompletedActivity` in ONE transaction
    removes the newest same-type log entry, re-anchors the schedule, and
    refuses when the log's date is not the live `lastCompletedAt`;
    same-day double completion rolls back to the earlier record.
  - component tests: Today success banner ("Watered {plant} · next due
    {date}") with Undo (busy + failure-with-retry); plan-section success
    banner with Undo; labeled action affordance on detail rows (tooltip
    present); history: Undo only on the newest entry whose date still equals
    the activity's `lastCompletedAt`, confirm dialog states the note is
    deleted too, delete renamed "Delete history record" with "This does not
    change the current schedule".
  GREEN: `undoCompleteActivity` (domain/schedule.ts),
  `undoCompletedActivity` (repositories.ts, transaction over plants+careLog),
  success notice + Undo on Today and ScheduleCard, ActivityAction native
  tooltip, Banner "success" kind, ConfirmDialog `tone`, history Undo action
  (primary-toned dialog) + renamed delete record.
  Observed RED 2026-12-14: 21 intended failures across 6 files while the
  95 other cases in those files kept passing; the 2 plant-detail suites
  moved to the renamed "Delete Watering record" wording in the same step.
  Deferred from UX-03 (follow-up in this phase): optional completion note at
  the notice ("Add a note") — no required step.
- [x] T008 UX-04 One schedule editor: the card's per-row Edit is the only
  interval editor (now on all four activity types, with per-type bounds and
  an inline explanation that saving recomputes next due from the anchor —
  FR-011); the duplicate Days/Apply editor in Adjust plan was removed and
  that section became "Correct schedule" (CorrectScheduleControl): direct
  last-completed/next-due overrides saved exactly as typed, history never
  changed, Apply disabled with a rendered explanation when unchanged or
  invalid, and a visible failure message without leaking causes.
  RED observed 2026-12-14 (plan-section filed failed on the missing module;
  5 case failures in schedule-card/plant-detail-screen/admin); full suite
  525 passing afterwards, typecheck and lint clean.
- [x] T009 UX-13 Plant cards show the most urgent activity (earliest
  nextDueAt across the schedule, labeled by type), not only watering;
  count of other activities when relevant; no extra dense date rows.
  RED observed 2026-12-14: 7 intended failures (4 unit cases for the new
  pure `mostUrgentActivity` + 3 plant-list cases) with 28 sibling cases
  green. GREEN: domain helper (earliest cross-type win, overdue-over-today,
  stable same-date tie order, null for empty) and the card line rendered
  from the winner ("Fertilizing: 2026-12-13 · 1 more due") with its
  due-state pill; single-activity plants keep "Watering: {date}" with no
  count.
  Stabilization in the same step: the full suite intermittently starved the
  enrichment screen's live-query chain past every wait (7 forks on an
  8-core machine); `vitest.config.ts` caps forks at 4 and the one affected
  test gets a typed 8s waitFor. Verified: full suite 6/532 on five
  consecutive runs (the intentional 006 RED only); typecheck + lint clean.
- [ ] T010 UX-09 + UX-10 First-run CTA: "Add your first plant" primary action
  on Today's empty state; backup guidance deferred until data exists.
  Selected-species: search collapses to a summary card with **Change**,
  form text preserved across species change, generic button reworded
  "My plant isn't listed."

## Phase 3 — Supporting journeys

- [ ] T011 UX-11 Generic add shows the starting plan (e.g. water every
  14 days, nothing else) before saving; review depth consistent across
  bundled / generic / external add flows.
- [ ] T012 UX-15 Restore becomes one stateful dialog: current vs incoming
  counts, "Back up current plants first", destructive action gated on
  validated file, progress then success with "Open my plants", unique
  accessible titles per dialog instance.
- [ ] T013 UX-14 Enrichment dead end: one contextual empty state with
  "Set up enrichment" → Settings; remove duplicated bundled advice; readable
  attribution + humanized fetch date; technical URL/timestamp demoted.
- [ ] T014 Accessibility + discovery polish: semantic link/button for plant
  cards (Space key must not scroll), Upcoming pill contrast verified against
  WCAG AA, restore danger zone visually isolated, Add screen's
  "Plant saved / Add another" model resolved, browser console warnings
  added to the UI regression gate.

## Commit plan

One commit per completed phase (matching group commits). The 006 pause and
its RED test state are untouched by this feature.
