# Feature Specification: Plant Info Page Restyle

**Feature Branch**: `004-plant-info-restyle`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Restyle the plant info page (the single-plant detail screen) to follow the visual pattern of a user-provided reference screenshot, while keeping all current behavior and content. Target pattern from the reference: a prominent plant card showing the plant's display name with its species scientific name as styled secondary text; the care schedule presented as label + date rows in which each upcoming activity date is color-coded by activity type (watering, fertilizing, misting/spraying); circular icon action buttons (one per activity type) arranged on the card edge that complete the corresponding care activity with one tap; overdue/due emphasis on dates. Constraints chosen by the user: reuse the app's existing light/dark adaptive color themes and design system (no fixed dark mode, no photo backgrounds); UI text stays English; scope is the plant detail screen only (no care-hub overview screen, no room grouping/sort controls). Existing behavior to preserve: edit/delete, plan adjustments, care information sections (bundled + external enrichment states), history."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Glanceable color-coded schedule card (Priority: P1)

A plant owner opens a plant's info page and sees the plant presented as one prominent card: the plant's display name (or species common name when no display name is set) as the heading, the species' scientific name beneath it as quieter secondary text, and below that one row per tracked care activity showing the activity's label and its next due date. Each date is tinted with a color assigned to that activity type, so a person can tell watering dates from fertilizing dates at a glance. A date whose care is overdue stands out from upcoming dates without relying on color alone.

**Why this priority**: The schedule is the heart of the reference design and of the page itself; without it the redesign has no substance. It is pure presentation of data that already exists, so it delivers the reference's core value on its own.

**Independent Test**: Open a plant with tracked activities; observe the card header (name + scientific name) and one schedule row per activity with a per-type colored date; make one activity overdue and confirm its row is emphasized by more than color. Fully verifiable by viewing the page.

**Acceptance Scenarios**:

1. **Given** a plant with a display name and a known species, **When** the info page is opened, **Then** the card heading shows the display name with the scientific name as secondary text beneath or beside it.
2. **Given** a plant with a display name and an unknown species, **When** the info page is opened, **Then** the heading shows the display name with no empty secondary line pretending to be a scientific name (the existing generic-species labeling still applies elsewhere on the page).
3. **Given** a plant tracking watering and fertilizing, **When** the info page is opened, **Then** each activity appears as its own row showing the activity's label and next due date, and the two dates use different, type-consistent colors.
4. **Given** one of the plant's activities is overdue, **When** the info page is opened, **Then** that activity's row is emphasized (distinct from upcoming rows) via at least one non-color cue such as a visible status word or weight treatment.
5. **Given** a plant whose care was just completed so the next due date moved forward, **When** the info page is re-opened, **Then** the schedule rows reflect the new dates.

---

### User Story 2 - One-tap circular activity completion (Priority: P2)

From the same schedule card, the plant owner completes a care activity with a single tap on a circular icon button on the card's edge — one button per tracked activity. Tapping it records the completion as of today, advances that activity's next due date, and adds an entry to the plant's history, exactly as completion works elsewhere in the app today. The result is visible immediately on the card; if completion fails, a specific message is shown and the schedule stays unchanged.

**Why this priority**: The reference makes doing-the-care as effortless as reading-it; completing from the info page (previously possible only from the daily task list) is the interaction that makes the new pattern worthwhile. It builds directly on Story 1's card.

**Independent Test**: On a plant with at least two activities, tap one activity's circular button; confirm that activity's date advances, the other activity's date does not, a history entry appears, and a failed completion leaves dates untouched with a visible error.

**Acceptance Scenarios**:

1. **Given** a plant showing several schedule rows, **When** the owner taps the circular button for watering, **Then** the watering completion is recorded for today, the next watering date advances, and other activities' dates are unchanged.
2. **Given** the same tap, **When** the owner opens the plant's history section, **Then** the completed entry appears with today's date (same completion record the existing flows write).
3. **Given** completion fails (e.g., the record cannot be saved on the device), **When** the button was tapped, **Then** a specific, user-comprehensible message is visible, the schedule shows the pre-tap dates, and the raw failure details are not dumped on the page.
4. **Given** each circular button, **When** examined, **Then** each has an accessible name identifying both the activity and the plant, so the action is understandable without seeing the icon.
5. **Given** an activity whose due state is overdue, **When** the owner taps its button, **Then** completion works the same as for upcoming activities.

---

### User Story 3 - Coherent page, both color schemes (Priority: P3)

The rest of the plant info page — plan adjustments, care information (including the bundled advice and external enrichment states), history, and edit/delete affordances — adopts the same card-and-typography language as the schedule card, so the page reads as one designed surface rather than mixed styles. Everything renders legibly in both the light and the dark color scheme, using the app's existing theme values; no separate always-dark styling and no background photographs are introduced. All previously existing behaviors on the page keep working unchanged.

**Why this priority**: Consistency and theme correctness are the polish that makes the page feel finished, but they add no standalone capability — the page is already usable after Stories 1–2.

**Independent Test**: Walk the page section by section in both color schemes and in the existing flows (edit, delete confirmation, plan adjustment, care info states, history); confirm consistent card treatment, legible text, and unchanged behavior.

**Acceptance Scenarios**:

1. **Given** the full page in the dark color scheme, **When** inspected section by section, **Then** every section uses the shared card/typography treatment and all text, dates, and buttons are legible.
2. **Given** the full page in the light color scheme, **When** inspected the same way, **Then** the same consistency and legibility hold; the page did not hardcode the reference's dark look.
3. **Given** each pre-existing flow on the page (edit, delete with confirmation, plan adjustment, care information in its various states, history), **When** exercised, **Then** each behaves exactly as before this feature.
4. **Given** the enrichment information area in anyone of its known states (not enabled, no match, needs selection, cached content, refresh failure), **When** displayed, **Then** the state is still visible and specific — restyle did not flatten distinct states into one look without their cues.

### Edge Cases

- What happens when the plant has a very long display name or scientific name? The header wraps within the card; layout does not overlap the schedule rows or action buttons.
- What happens when a plant has many tracked activities (e.g., watering, fertilizing, repotting, humidity plus added ones)? Rows and circular buttons stack cleanly; buttons remain individually reachable and labeled.
- What happens when an activity is due today (not yet overdue)? Its emphasis sits between upcoming and overdue: not alarming, but not unmarked; consistent with the app's existing due-state vocabulary.
- What happens when the user taps the completion button twice in quick succession? The second tap is either ignored while the first is in flight or results in one coherent state (a double-advance followed by a consistent card) — never a confusing half-updated card or silent data loss.
- What happens when the page is opened offline? Presentation and completion work fully offline; the existing offline cues for enrichment content still show.
- What happens when the species is unknown? Header degrades gracefully (display name only); schedule and actions are unaffected.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The plant info page MUST present, as the page's leading card, the plant's display name (falling back to the species common name, then to the existing unnamed-plant label) with the species' scientific name as secondary text when a species is known.
- **FR-002**: The leading card MUST list one schedule row per tracked care activity, each row showing the activity's display label and that activity's next due date.
- **FR-003**: Each schedule date MUST be color-coded by its activity type with a consistent mapping (same type always renders the same date color across the page; different types render distinguishably different colors).
- **FR-004**: Overdue schedule rows MUST receive additional emphasis distinct from upcoming rows, conveyed by at least one non-color cue (e.g., status word or weight), and due-today rows MUST be distinguishable from both.
- **FR-005**: The leading card MUST provide a circular icon action button per tracked activity, positioned along the card's edge, that completes that activity in a single interaction: recording today's completion and advancing that activity's next due date.
- **FR-006**: Completion from the info page MUST produce exactly the same recorded outcome as the app's existing completion flow (same completion record, same history entry, same resulting dates), and MUST NOT alter the plan's intervals or any other activity.
- **FR-007**: Every circular action button MUST have an accessible name identifying the activity and the plant, and MUST NOT be the sole means of understanding the row (labels remain visible text).
- **FR-008**: When completion fails, the page MUST show a specific, user-comprehensible message, preserve the pre-tap schedule, and make retrying possible without losing the page.
- **FR-009**: The remaining page sections (plan adjustment, care information in all its states, history, edit/delete) MUST adopt the same card and typography treatment as the leading card, with all their existing behaviors, states, and messages unchanged.
- **FR-010**: The page MUST remain fully legible and correctly styled in both the light and the dark color scheme, using the app's existing theme values; the design MUST NOT introduce a fixed always-dark appearance, background photographs, or new visual dependencies.
- **FR-011**: All user-facing text on the page MUST remain in English.
- **FR-012 (follow-up amendment)**: The page MUST let the user correct a watering
  or fertilizing entry inline on the leading card — its interval (whole days
  1–365), next due date, and last completed date (blank = never) — and MUST let
  the user edit a history entry's completion date and note or delete a history
  entry behind a confirmation. Invalid intervals/dates MUST be rejected before
  saving, writes MUST go through the repository contracts, and a failed save
  MUST show a specific message while keeping the entered values available for
  retry.

### Key Entities *(include if feature involves data)*

- **Plant**: the single tracked plant whose page is viewed; has an optional display name, an optional location, and a set of tracked care activities. Not modified by this feature beyond writing completion records the app already supports.
- **Care activity**: one tracked routine of the plant (types in current use include watering, fertilizing, repotting, humidity); has a type, a next due date, and a last-completed record. Completion advances its dates.
- **Species**: the plant's optional linked species knowledge; provides the common name and scientific name(s) used in the card header and elsewhere on the page.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can complete any tracked care activity directly on the plant info page with a single tap, without navigating away, and the resulting date change is visible immediately on the card.
- **SC-002**: In an inspection of the schedule card, 100% of shown activities display both a text label and a per-type date color, and the date colors are mutually distinguishable for the activity types in use.
- **SC-003**: 100% of overdue rows carry a non-color emphasis cue and are identifiable as overdue in both color schemes.
- **SC-004**: Every pre-existing user flow on the page (edit, delete, plan adjustment, care information states, history) passes its existing acceptance behavior unchanged after the restyle.
- **SC-005**: A structured pass over the page's defined states in both the light and dark schemes finds no illegible text, no overlapping elements, and no style inconsistent with app theme values.

## Assumptions

- The reference screenshot serves as a layout/pattern reference only; its fixed-dark styling and Ukrainian labels are explicitly out of scope per the user's decisions (existing adaptive themes, English text).
- Completion semantics, history recording, and date recompute reuse the app's existing "mark as done" behavior; this feature adds no new data model beyond what completion already writes.
- The color-per-activity-type mapping establishes the convention for the activity types in current use (watering, fertilizing, repotting, humidity) and extends by the same convention if new types appear.
- Activity-type icons come from the existing app icon set; an activity type without a dedicated icon uses a generic mark while keeping its text label.
- Single-user, local-first usage; no accounts, networking, or synchronization changes are involved.
- Follow-up user decision (2026-12-10): history entries are correctable on this
  page (edit date/note, delete behind a confirmation), superseding the earlier
  insert-only history *UI affordance*; new completions are still appended and
  the stored row shape is unchanged.
- The uncommitted in-flight changes on the current branch (feature 003 follow-up work touching the same files) are kept intact, not reverted or absorbed by this feature's work.
