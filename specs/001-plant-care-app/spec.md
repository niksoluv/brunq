# Feature Specification: Smart Plant Care MVP

**Feature Branch**: `001-plant-care-app`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "I want to create app similar to https://app.brunq.net/. I want to be able to add my plants ald app should decide how to take care of specific plant. first version should be web only, but forther application should be able to be packaged into apk file and installed on android device. no need to identify plant via image, but app should find useful info and tips from somewhere on the internet (use some free api etc.)"

## Clarifications

### Session 2026-12-08

- Q: Which UI framework should version 1 target? → A: React (constraint
  stated by the product owner; formal framework decision lands in
  /speckit-plan)
- Q: Should watering and other care activities run on one constant interval
  per plant all year, or should the app automatically slow them down in
  winter? → A: One constant interval per activity all year, adjustable
  manually per plant (Option A); no automatic seasonal adjustment
- Q: Once reminders are enabled, how often should the app notify about an
  activity that is due? → A: One reminder when the activity becomes due; no
  further notifications for the same overdue activity (Option A)

## User Scenarios & Testing *(mandatory)*

<!--
  IMPORTANT: User stories should be PRIORITIZED as user journeys ordered by importance.
  Each user story/journey must be INDEPENDENTLY TESTABLE - meaning if you implement just ONE of them,
  you should still have a viable MVP (Minimum Viable Product) that delivers value.
-->

### User Story 1 - Add a plant and get its care plan (Priority: P1)

A plant owner opens the app, presses "Add plant", searches for their plant's
species by common or botanical name (e.g. "monstera", "Monstera deliciosa"),
optionally gives the plant a nickname and notes its home location
(e.g. "living room"), and saves it. The app then decides how to care for that
specific plant: it produces a personalized care plan (a schedule of care
activities, with watering as the core activity) derived from species-level
knowledge — the user never has to draft a schedule themselves. The plan is
shown right away, including what is due next and when.

**Why this priority**: This is the core promise of the app ("I add my plants
and the app decides how to take care of them"). Without it there is no
product.

**Independent Test**: Can be fully tested by adding one plant with a chosen
species and verifying that a per-plant care schedule with watering appears
immediately. Delivers value on its own: the owner now knows what their plant
needs.

**Acceptance Scenarios**:

1. **Given** the app is open, **When** the owner starts "Add plant" and types
   a fragment of a species name (common or botanical), **Then** matching
   species suggestions appear while typing.
2. **Given** the owner has selected a species, entered an optional nickname
   and location, **When** they save the plant, **Then** the plant appears in
   the app with an automatically generated care plan, without the owner
   manually configuring any schedule.
3. **Given** two plants of the same species but with different home
   locations, **When** both are added, **Then** each gets its own care plan
   and task list, tracked independently.
4. **Given** the care plan for a plant, **When** the owner views it, **Then**
   the next care activities (with dates) are visible.

---

### User Story 2 - See and complete what the plants need today (Priority: P2)

The plant owner opens the app (or a day later re-opens it) and sees a single
overview of everything their plants need right now: which activities are due
today, which are overdue, and which are coming up soon. They mark a task as
done with one action, and the app records the event and recalculates when the
next instance of that activity is due — the app keeps deciding the schedule
as ownership continues.

**Why this priority**: This is what makes the app useful after the first
session — it turns the generated plan into ongoing help. It depends on story
1 but delivers the daily value.

**Independent Test**: Can be fully tested by adding two plants, fast-forwarding
(or simulating) time, opening the app, and verifying tasks are due as planned,
that marking one done records it and schedules the next occurrence, and that
overdue items are visibly flagged.

**Acceptance Scenarios**:

1. **Given** a plant with an active care plan, **When** the owner opens the
   overview, **Then** every care activity that is due today or overdue is
   clearly flagged, grouped by date, without opening each plant.
2. **Given** a due task, **When** the owner marks it done, **Then** the
   completion is recorded in the plant's history and the next occurrence is
   rescheduled from that completion date.
3. **Given** a task that became overdue, **When** it is displayed, **Then**
   it is visually distinguished as overdue and is never silently completed
   or hidden by the system.
4. **Given** the owner opted into reminders, **When** a care activity
   becomes due, **Then** the owner receives a reminder on the device they
   used to enable it.

---

### User Story 3 - Get care information and tips for my plant (Priority: P3)

The plant owner opens a plant's detail page and finds useful information and
practical tips about it — what light it likes, ideal temperature, how often
to water in general terms, common problems — retrieved by the app from free
public internet sources about plants. Every externally sourced tip shows
where it came from and when it was fetched. If the internet or a source is
unreachable, the app still shows previously retrieved information marked with
its age, and everything the app itself knows about the plant keeps working.

**Why this priority**: Enriches the core loop and fulfills the requirement
that the app "find useful info and tips from somewhere on the internet", but
the app is already valuable and safe to plan around without it (stories 1–2
alone stand on species knowledge).

**Independent Test**: Can be fully tested by opening any added plant and
verifying care information and tips are shown with visible source
attribution, and that with network access disabled the app still opens the
plant page with cached information and the plan intact.

**Acceptance Scenarios**:

1. **Given** an added plant, **When** the owner opens its detail page,
   **Then** care information for its species is shown, covering at minimum
   watering, light, and temperature, together with practical tips.
2. **Given** care information is displayed, **When** the owner reads it,
   **Then** each piece of externally sourced information is attributed to its
   source with the date it was retrieved.
3. **Given** no network connection (or an unreachable source), **When** the
   owner opens the plant page, **Then** the plants list, care plan, and due
   tasks still work, cached care information is shown marked with the date it
   was last successfully fetched, and the failure to refresh is visibly
   communicated rather than silent.
4. **Given** the owner wants to learn more, **When** they view tips,
   **Then** they can tell which statements come from which source, so
   conflicting advice from different origins is detectable by comparison.

---

### User Story 4 - Keep the plan honest: adjust and look back (Priority: P4)

After living with the app a while, the plant owner adjusts reality: their
room is darker than the species default so waterings stretch out; or they
re-potted in summer and want that recorded. They can edit plant details,
tune the care plan for that specific plant (e.g. water less frequently than
the species default), and see a full history of every care activity ever
completed for that plant.

**Why this priority**: Builds trust and long-term accuracy, but the default
plan plus completion tracking (stories 1–2) is already usable; refinement
matters more with accumulated history.

**Independent Test**: Can be fully tested by adjusting one plant's care plan
frequency, verifying that only future tasks change while history stays
intact, and by checking the history view lists all completed activities with
dates.

**Acceptance Scenarios**:

1. **Given** a plant with a care plan, **When** the owner adjusts an activity
   frequency for that plant only, **Then** future scheduled occurrences
   follow the adjusted plan while the species default remains the baseline.
2. **Given** an adjusted plan, **When** the owner views the plant's history,
   **Then** completed activities recorded before the adjustment are
   unchanged.
3. **Given** any plant, **When** the owner opens its history, **Then** every
   completed care activity is listed with type, date, and any note the owner
   added.
4. **Given** a plant the owner no longer wants tracked, **When** they delete
   it after an explicit confirmation, **Then** it and its tasks no longer
   appear anywhere in the app and its history is removed.

---

### Edge Cases

- What happens when the searched species cannot be found? The app offers the
  closest matching suggestions; if none fit, the owner can still add the
  plant without a species match, and it receives a generic, clearly-labeled
  conservative care plan (low frequency watering) marked as such everywhere
  it is shown — it is never mistaken for species-specific advice.
- What happens when the same plant is accidentally added twice? Both entries
  are allowed and tracked independently; the owner can delete the duplicate
  via the normal delete flow (with confirmation).
- What happens when the owner returns after a long absence with many overdue
  tasks? The overdue backlog is shown in full, grouped by how stale it is,
  with nothing auto-completed, auto-deleted, or hidden; marking a backlog
  task done clears it.
- What happens when an activity is completed early? The next occurrence is
  rescheduled from the completion date, and the plant's history reflects the
  actual, not idealized, cadence.
- What happens when care information sources expose conflicting advice? The
  recurring care plan always derives from the app's own species knowledge
  baseline; externally sourced tips are clearly attributed so the owner can
  weigh them, and never silently override the plan.
- What happens when the owner clears browser data between sessions? Data
  persistence relies on device/browser storage; the owner is warned at first
  use that the app keeps data on their device, and an export/import function
  allows recovering their collection (see FR-013).
- What happens when a reminder cannot be delivered (permissions denied /
  reminders disabled)? Scheduling never depends on reminders; the app remains
  fully usable by just opening it, with due/overdue items always visible in
  the app itself.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST let the user add a plant by selecting a species
  from a searchable catalog that includes the 50 most common houseplant
  species, searchable by common name and botanical name.
- **FR-002**: The system MUST let the user optionally set, per plant: a
  display name, its home location, and the date it was added (defaulting to
  the day of creation).
- **FR-003**: The system MUST automatically generate a care plan for each
  added plant, derived from species-level knowledge without manual
  configuration by the user, and the plan MUST include a watering schedule at
  minimum, with fertilizing, repotting, and humidity care included where
  species knowledge provides them.
- **FR-004**: The system MUST track each care activity per plant and decide
  when it is next due from the plan's frequency and the most recent
  completion. Scheduling uses one constant interval per activity (no
  automatic seasonal adjustment in v1); the user retunes intervals manually
  per plant as in FR-011.
- **FR-005**: The system MUST provide one overview across all plants showing
  due-today, overdue, and upcoming care activities, grouped by date.
- **FR-006**: The system MUST let the user mark a care activity as done in
  one action, record the completion with a timestamp, and recalculate the
  next occurrence from the completion date.
- **FR-007**: The system MUST visibly distinguish overdue activities and MUST
  never auto-complete, auto-delete, or hide them.
- **FR-008**: The system MUST show per-plant care information (at minimum
  watering, light, and temperature) and practical tips for the plant's
  species, retrieved from free public internet sources.
- **FR-009**: The system MUST display visible source attribution and the
  retrieval date on every externally sourced piece of care information or tip.
- **FR-010**: The system MUST keep previously retrieved care information
  available when external sources are unreachable, marked with the date it
  was last successfully fetched, and MUST visibly communicate refresh failure.
- **FR-011**: The system MUST let the user edit plant details and adjust
  care-plan activity frequencies for a specific plant; adjustments affect
  only future occurrences and never alter recorded history.
- **FR-012**: The system MUST keep, per plant, a history log of all completed
  care activities (type, date, optional note) that the user can view.
- **FR-013**: The user MUST be able to export the complete data collection
  (plants, plans, history) as a portable backup file, and import such a file
  to restore or migrate their collection to a different device.
- **FR-014**: All user data MUST persist between sessions on the user's
  device, without accounts, sign-in, or re-entry.
- **FR-015**: Deleting a plant MUST require explicit confirmation, after
  which the plant, its tasks, and its history are removed from the app.
- **FR-016**: The system MUST support the delivery of care reminders through
  device/browser notifications on an opt-in basis, without relying on them
  for anything scheduled. A reminder is delivered once, when the activity
  becomes due; the system MUST NOT send additional notifications for the
  same overdue activity.
- **FR-017**: The interface MUST be fully usable in landscape and portrait
  orientations on both desktop and mobile device screens.

### Non-Functional Requirements

- **NFR-001**: The product MUST be delivered as a single web application
  usable in mainstream current-generation desktop and mobile browsers for
  version 1, and its app-level design MUST support later delivery as an
  installed Android app without discarding the application itself.
- **NFR-002**: Care information MUST be sourced only from free public
  internet sources; no paid data services are permitted in version 1.
- **NFR-003**: No personal data collection beyond the plant care data the
  user enters: the app MUST function without accounts, tracking, or sharing
  user data with third parties other than the public information sources
  used for plant knowledge.

### Key Entities *(include if feature involves data)*

- **Plant**: one physical plant the user owns; attributes include species
  (may be unknown), display name, home location, date added, and active care
  plan adjustments; owns its tasks and history.
- **Species**: a botanical species in the searchable catalog; attributes
  include common name, botanical name, and the species-level care knowledge
  baseline (watering frequency, light, temperature, and other care factors)
  from which care plans are generated.
- **Care Plan**: the set of care activities with frequencies for one plant,
  derived from the species baseline and any user adjustments.
- **Care Activity**: one recurring care type (e.g. watering, fertilizing,
  repotting) with its frequency, completion rule, and next-due calculation.
- **Care Log Entry**: a completed care activity: type, timestamp, optional
  user note; belongs to one plant; immutable once recorded.
- **Care Information Source**: an external public source of plant knowledge;
  tracks what was fetched, when, and how to attribute it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can add a plant and see its personalized care plan in
  under 1 minute, in at most 3 interactions from the app's home screen.
- **SC-002**: Care activities scheduled for the next 30 days are visible for
  a plant within 5 seconds of the plant being added.
- **SC-003**: At least 90% of the 50 most common houseplant species in the
  catalog provide care knowledge complete enough to generate a working
  watering schedule, plus light and temperature information.
- **SC-004**: 100% of externally sourced care information and tips shown to
  the user display their source attribution.
- **SC-005**: A user with 10 plants can complete their daily care-overview
  check (review and mark done what is due) in under 30 seconds.
- **SC-006**: Data persists: closing and reopening the app on the same
  device shows the identical plant collection with no re-entry.
- **SC-007**: With no network access, the app still opens within 10 seconds
  and remains usable for its core scheduling functions.

## Assumptions

- **UI framework**: React, chosen by the product owner as a v1 constraint
  (see Clarifications); /speckit-plan formalizes the surrounding stack with
  this as a fixed input.
- **Single user**: this is a personal plant-care tool; no accounts,
  multi-user profiles, or sharing are in scope for version 1.
- **Local-first data**: version 1 keeps all data on the user's device
  (browser storage); export/import (FR-013) provides portability. Cross-device
  live sync and a hosted backend are out of scope until the Android version
  needs them.
- **English UI** in version 1; other languages are a later concern.
- **Reminders** are best-effort, opt-in, single-shot at due time (see
  FR-016), and delivered through the device platform's notification
  mechanism available to the app; they are never a prerequisite for correct
  scheduling.
- **Species knowledge baseline**: the catalog ships with built-in care
  knowledge for its species; free public internet sources enrich it and
  provide tips. Plant identification from images is explicitly out of scope,
  per the product owner's request — the user names their plant's species
  from search suggestions instead.
- **Future Android delivery**: version 1 is web-only; the stated product
  path is packaging the same app into an APK for Android later, which motivates
  NFR-001 and FR-013 and shapes no version 1 feature by itself.
- **Out of scope for version 1**: image-based plant identification, photo
  uploads, plant-health diagnosis, multi-user support, cloud sync, paid data
  services, social features, automatic seasonal/dormancy schedule adjustment
  (candidate follow-up — manual adjustment covers it meanwhile).
