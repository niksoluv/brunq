# Phase 0 Research: Plant Info Page Restyle

Feature: [plan.md](./plan.md) · [spec.md](./spec.md) · Date: 2026-12-10

The technical context raised no NEEDS CLARIFICATION markers — the stack, storage, and
testing approach carry over unchanged. Open questions were therefore design-shape
decisions, resolved here. The scope constraints (info page only, adaptive themes,
English text) were decided with the user before this phase and are restated in
research R6.

## R1 — Where the redesign lives: one leading card replaces `PlanSection`

**Decision**: Replace `src/components/plant-detail/PlanSection.tsx` with a single
`ScheduleCard` component that owns the plant identity header (display name with the
species' botanical name as secondary text), the per-activity schedule rows
(status pill + label + interval/last-completed supporting text + next-due date), and
the right-edge rail of circular action buttons. `PlantDetailScreen` renders the
leading card first and stops rendering its own separate screen-title and
location lines (the card carries them; nothing is shown twice).

**Rationale**: The reference pattern is one prominent card whose header, schedule
rows, and edge actions form a single visual unit. Splitting identity, schedule, and
actions across separate existing components would produce stacked cards that read as
three surfaces, not the reference's one. Replacing `PlanSection` (rather than adding
a component beside it) avoids two adjacent cards showing the same dates.

**Alternatives considered**:
- *New header card + retained PlanSection* — rejected: duplicated identity text and
  two schedule surfaces; contradicts FR-001's "leading card".
- *Keep `PlanSection` name with new internals* — rejected: the component's contract
  gains actions and identity ownership; keeping the old name would mislead every
  future reader ("read-only plan view" is what the current name documents).

## R2 — Circular action buttons and icons without a new dependency

**Decision**: Build the action rail on MUI's `IconButton` (round shape) and `SvgIcon`,
both exported by the already-installed `@mui/material` package, with hand-rolled
inline-SVG glyphs per activity type (watering = droplet, fertilizing = granules,
repotting = pot, humidity = mist), colored via `currentColor`.

**Rationale**: Constitution III: drawing four small paths is trivially easy, while an
icon package would add a dependency for four glyphs and introduce version-alignment
risk with MUI v9. `currentColor` keeps the glyphs working in both color schemes with
zero extra tokens.

**Alternatives considered**:
- *`@mui/icons-material` package* — rejected: large dependency for four icons; needs
  version pinning against `@mui/material` v9; YAGNI.
- *Emoji/character glyphs* — rejected: platform-dependent rendering, no color control,
  poor screen-reader/visual consistency.
- *Image assets* — rejected: not themeable, weight on the PWA bundle.

## R3 — Color-coding dates from existing scheme tokens

**Decision**: Map each activity type to an existing palette role, exported from the
design layer as a typed constant (`activityColor.ts`): watering → `info` (blue, as in
the reference), fertilizing → `warning` (amber), humidity → `primary` (green),
repotting → `text-secondary` (neutral gray). The date text uses this role through a
backward-compatible optional `color` prop on the `Typography` atom. Overdue/due-today
emphasis keeps the existing `StatusPill` (soft-tone chip + label), which is the
non-color cue FR-004 requires; the date colors encode type, the pill encodes due
state, so the two encodings never fight.

**Rationale**: The 002 design contract carries the palette verbatim as the single
source of visual values; `info`/`warning`/`primary` already exist per scheme and are
mutually distinguishable. Repotting is the rarest, least urgent routine — a neutral
gray distinguishes it without inventing palette tokens.

**Alternatives considered**:
- *New fifth scheme color for repotting* — rejected: modifies the 002 carried-verbatim
  palette and adds a token for a rare type.
- *Repotting → `error`* — rejected: red conveys failure; semantically wrong.
- *Color the whole row* — rejected: colors the label/prose too, hurting legibility;
  the reference colors the date values.

## R4 — Completion semantics: reuse the existing contract exactly

**Decision**: The action rail calls `completeCareActivity({ plant, type, completedAt:
todayISO() })` — the same repository function, transaction, and resulting records the
Overview screen uses. The tapped button enters a per-activity busy state (disabled)
until the promise settles; failure renders a specific visible message (Banner) and the
transaction's atomicity leaves the pre-tap schedule untouched. No note is attached
(one-tap completion, matching the existing overview behavior).

**Rationale**: FR-006 requires identical outcome to the existing flow; the function
already guarantees the plan/history can never drift apart by performing both writes in
one transaction. Per-activity busy state resolves the double-tap edge case without new
persistence semantics.

**Alternatives considered**:
- *Inline Dexie writes from the component* — rejected: reaches around the repository
  contract (constitution IV); duplicates the transaction.
- *Confirm dialog before completing* — rejected: the reference's value is one-tap
  completion, and completion is idempotent-in-intent (an extra "done" record is the
  same outcome the overview flow already allows); add friction only if tasks/review
  find the risk real.

## R5 — Test approach and stable hooks

**Decision**: Vitest + Testing Library component tests drive every behavior:
identity-header variants (named/unnamed, known/unknown species), one row per activity
with per-type date colors (asserted via a stable `data-activity` attribute on the date
element plus the MUI color class), overdue/due-today emphasis via the rendered
`StatusPill` label, accessible button names (`Complete <label> for <plant>` — the
same vocabulary the Overview screen already uses), completion success/failure against
a fake-indexeddb repository, and a both-schemes pass using the suite's established
scheme-render pattern. Existing component tests for `InfoSection`, adjustments, and
history run unchanged as the FR-009 regression net, updated only where the shared
markup legitimately changed.

**Rationale**: Every FR becomes a DOM-verifiable assertion without depending on CSS
values; the `data-activity` hook is the same testability convention the codebase
already uses (`data-variant`, `data-status`).

**Alternatives considered**:
- *Asserting computed CSS variables* — rejected: jsdom does not compute MUI theme CSS
  reliably; brittle against refactors that keep visual semantics.
- *Snapshot tests* — rejected: the project's review culture expects behavioral tests.

## R6 — Confirmed scope boundaries (user decisions, restated)

**Decision**: Info page only (no care-hub/room-grouping/sort screen); existing
adaptive light/dark themes and theme tokens (no always-dark replica, no photo
backgrounds); English UI text; new feature 004 planned independently of the
code-complete 003 feature.

**Rationale**: User-confirmed via structured clarification before planning. The
reference screenshot supplies layout/pattern only — its fixed-dark styling, Ukrainian
labels, room grouping, sort control, and bulk-select affordance are explicitly out of
scope.

**Alternatives considered**: Care-hub screen and/or always-dark replica — documented
in spec.md Assumptions as out of scope for this feature.

## R7 — Entry corrections (follow-up, 2026-12-10)

**Decision**: Correct watering/fertilizing entries inline on the leading card
(interval, next due date, last completed date), writing the corrected activity
list through `plantsRepository.update`. Correct history entries by replacing one
care-log row (`careLogRepository.update`) or deleting it behind a confirmation
(`careLogRepository.delete`). Dates validate through the pure `isValidISODate`
helper; a failed write keeps the form values and shows a specific message.

**Rationale**: User request. Both paths stay inside the existing repository
contracts (no direct Dexie writes from components), need no schema/migration
change, and preserve the completion transaction untouched. Corrections are
explicit rewrites, not schedule recalculation: changing a history record must not
silently move the plant's dates, and the user controls the schedule fields
directly.

**Alternatives considered**:
- *Auto-recompute next due from a corrected last-completed date* — rejected:
  the user selected explicit fields; silent recalculation could overwrite values
  they just set. The editor shows and saves exactly what is entered.
- *Retroactive schedule update on history edit/delete* — rejected: conflates two
  independent records and makes the outcome hard to predict.
- *Keep history immutable and only add notes* — rejected by the user's explicit
  request to edit/delete history entries; this intentionally supersedes the
  earlier insert-only UI affordance (row shape unchanged).
