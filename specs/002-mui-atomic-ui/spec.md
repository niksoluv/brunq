# Feature Specification: Material UI & Atomic Design UI Migration

**Feature Branch**: `002-mui-atomic-ui`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "Migrate the UI layer to Material UI with an atomic design structure. brunq v1 MVP (feature 001-plant-care-app) is working. This feature refactors the UI layer only; it must not change any app behavior." Full description recorded during `/speckit-specify` invocation (see Assumptions for decisions carried from it).

## Clarifications

### Session 2026-12-09

- Q: How closely should migrated screens match today's visual look — exact v1 styling, palette-only with library-standard component look, or hybrid? → A: **Palette-level migration** — v1 colors, light/dark schemes and overall tone are carried over; components use the library's standard shapes, spacing and elevation; least custom styling code.
- Q: Should the species search keep the v1 inline suggestion list or use the component library's standard combobox? → A: **Library-standard combobox** — options drop down from the field as you type with standard keyboard/pointer behavior; search results and matching (common + botanical names) stay identical to v1.
- Q: Should the total app asset-size guardrail stay at 2× the v1 baseline (385 KB), or be tightened for a leaner install? → A: **Keep the 2× ceiling** — hard cap at 771 KB delivered assets; the actual measured delta is recorded in the plan; deliberate tightening is deferred to a later feature.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consistent app shell with automatic dark mode (Priority: P1)

The owner opens the app and everything around the content — the navigation shell (app bar + bottom navigation), banners, dialogs, empty states, status pills — is rendered by a unified visual system that looks consistent with the current green-palette design, in both light and dark mode, following the device setting automatically. All five screens (Overview, Plants, Add plant, Plant detail, Settings) open and behave exactly as in v1.

**Why this priority**: This is the foundation slice. Shared feedback components and the shell are used on every screen; every later slice builds on them. It delivers a visible, self-contained improvement with zero behavior change.

**Independent Test**: Can be fully tested by touring all five screens on a system in each color scheme and exercising one banner, one confirm dialog, and one empty state — delivers a visually consistent shell with v1 behavior.

**Acceptance Scenarios**:

1. **Given** a device whose system mode is dark and a fresh app load, **When** any screen opens, **Then** it renders in the dark scheme automatically, with no manual toggle and no reload.
2. **Given** any screen, **When** the user moves between the navigation tabs, **Then** each screen opens with identical data and behavior as v1.
3. **Given** a destructive action is offered anywhere in the app, **When** its confirmation dialog is shown, **Then** the action is blocked until explicit confirmation, and cancelling leaves data unchanged.
4. **Given** the device is offline, **When** the app loads, **Then** all fonts and icons render from bundled assets with zero external requests.

---

### User Story 2 - Add-plant form migrated with unchanged outcomes (Priority: P2)

The owner adds a plant through the redesigned form: the species search uses the component library's standard combobox and matches by common and botanical name exactly as before, validation behaves identically, and a saved plant produces the same care plan (watering, fertilizing, repotting, humidity) as v1.

**Why this priority**: Forms are the highest-interaction surface and the entry point for all data; migrating it early proves the form controls work under the test-first gate.

**Independent Test**: Can be fully tested by adding one valid plant and one invalid submission — delivers unchanged creation outcomes with the new form controls.

**Acceptance Scenarios**:

1. **Given** an empty collection, **When** the owner submits a valid species and name, **Then** the plant is created with the same care-plan fields and initial due dates as v1.
2. **Given** a required field is empty or a plant name duplicates an existing plant, **When** the form is submitted, **Then** the same v1 validation message surfaces and nothing is saved.
3. **Given** a partial species name is typed into the combobox, **When** matching options drop down as the owner types, **Then** the result set matches v1's (common and botanical names both searchable).

---

### User Story 3 - Task surfaces migrated (Priority: P2)

The owner uses Overview and the plant list: status pills (overdue / due today / upcoming), grouping, counts, badges, and the one-action complete flow behave identically to v1 while rendering through the new component system.

**Why this priority**: These are the daily-use surfaces where visual consistency of status information matters most; independent of the form slice.

**Independent Test**: Can be fully tested by creating plants in mixed due states and completing one task — delivers identical status presentation and scheduling behavior.

**Acceptance Scenarios**:

1. **Given** plants with mixed due states, **When** the Overview opens, **Then** grouping, counts, badges, and ordering are identical to v1.
2. **Given** a due task, **When** the owner taps its complete action, **Then** the task completes, the plant's history records the event, and the next occurrence is scheduled exactly as v1.

---

### User Story 4 - Plant detail and settings migrated (Priority: P3)

The owner works with the plant detail screen (info, plan, adjust plan, history, edit/delete) and settings (notifications, export/import): sections render cleanly and consistently, while adjust-plan logic and export/import round-trips are byte-identical in outcome to v1.

**Why this priority**: Completes coverage of the remaining screens; the most complex screen migrates last, once patterns are proven on smaller surfaces.

**Independent Test**: Can be fully tested by opening a plant, adjusting its plan, deleting another plant after confirmation, and round-tripping an export — delivers full-parity behavior on the last two surfaces.

**Acceptance Scenarios**:

1. **Given** a plant, **When** the owner adjusts its plan to water less, **Then** only future occurrences change and history is untouched, exactly as v1.
2. **Given** a plant is deleted with confirmation, **When** confirmed, **Then** the plant and its data are removed as in v1; cancelling via the dialog removes nothing.
3. **Given** settings, **When** export is invoked, **Then** the backup file matches the v1 export format; a subsequent import restores an identical collection.

---

### User Story 5 - Single source of visual truth, legacy styles retired (Priority: P3)

After all screens migrate, the visual system has exactly one source of truth: hand-rolled legacy CSS components (`.btn`, `.card`, `.badge-*` rules and similar) are deleted, visual values exist only in the theme, and the design layer is consumed only through its single public surface — enforced by an automated gate.

**Why this priority**: This is the cleanup that makes the migration durable — without it, two styling systems coexist and drift. It is only meaningful once US2–US4 are complete.

**Independent Test**: Can be fully tested by running the automated gates (import bound­ary check, legacy-CSS check, visual-value check) and a light/dark visual pass — delivers a codebase with one styling system.

**Acceptance Scenarios**:

1. **Given** the migration is complete, **When** the automated gate runs, **Then** zero UI-library imports exist outside the design layer, zero legacy CSS classes remain, and screens contain no hardcoded visual values.
2. **Given** any screen, **When** rendered, **Then** all interactive controls are keyboard-operable with clearly visible focus indication in both schemes.

---

### Edge Cases

- What happens when the OS switches between light and dark while the app is open? The appearance updates live, in under one second, without reload or user action.
- What happens when the app is used offline (airplane mode)? All primary journeys work; no font/icon/asset request leaves the device.
- What happens when a keyboard-only user navigates screens or dialogs? Every interactive control is reachable and shows a clearly visible focus indicator.
- What happens when app start fails (e.g., first-run data seeding fails)? The user sees the same visible, specific startup-error message as v1 — never a blank screen or silent failure.
- What happens on a slow/low-end device after the size increase? The measured asset-size guardrail (SC-003) keeps the app within acceptable load times; the delta is measured, not assumed.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST render every screen's visible elements using the shared UI component system; screens MUST NOT mix legacy hand-rolled styles with the new components after their migration pass completes.
- **FR-002**: System MUST source all visual values (colors, radii, spacing, typography) from a single theme definition: v1's palette and light/dark scheme values are carried over verbatim, while component shape, spacing and typography follow the component library's standard values — no hardcoded visual values in screen code.
- **FR-003**: System MUST switch between light and dark automatically following the device setting, with no user-facing toggle, no reload, and no visible flash of wrong-colored content.
- **FR-004**: System MUST bundle any fonts and icons locally; zero runtime requests to external CDNs.
- **FR-005**: System MUST preserve all v1 screens, routes, data flows, and outcomes (Overview, Plants, Add plant, Plant detail, Settings, reminders, export/import) — no behavior change.
- **FR-006**: Each legacy CSS component MUST be deleted once no screen uses it; at feature completion zero legacy styling rules remain.
- **FR-007**: Confirmations for destructive actions MUST block the action until explicitly confirmed, with visible, specific messages (unchanged from v1).
- **FR-008**: All error paths MUST stay visible (startup/seeding failure banner, export/import errors, validation messages) — never silently swallowed.
- **FR-009**: Every new shared UI component MUST ship with component tests written before its implementation (test-first gate).
- **FR-010**: Screens MUST consume UI components only through the design layer's one public surface; an automated gate MUST verify zero outside usage.
- **FR-011**: Total delivered asset size MUST NOT exceed 2× the measured v1 baseline (385 KB — hard cap 771 KB); the actual measured delta MUST be recorded in the plan; deliberate tightening of the ceiling is deferred to a later feature.
- **FR-012**: All interactive controls MUST remain keyboard-operable with clearly visible focus indication in both color schemes.

### Key Entities

*(none — this feature changes no data model; storage schema is unchanged)*

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of existing automated test suites pass — selector-only adaptations allowed — plus new suites for every new shared UI component.
- **SC-002**: The full smoke journey (add plant → see it due on Overview → complete it → see the item in plant history → export/import round-trip, offline) completes with results identical to v1.
- **SC-003**: Total delivered asset size stays at or below 771 KB (2× the v1 baseline of 385 KB), with the measured end state and delta documented in the plan.
- **SC-004**: In airplane mode, all primary journeys complete with zero external asset requests.
- **SC-005**: Switching the OS between light and dark updates the app's appearance live, within one second, with no manual action or reload.
- **SC-006**: The automated gates report zero findings: no UI-library imports outside the design layer, no remaining legacy CSS classes, no hardcoded visual values in screen code.
- **SC-007**: At least one representative screen type from each migration pass is visually verified in both color schemes (shell, form, list, detail, dialogs).

## Assumptions

- Single-user local-first app: no new user types, roles, or permissions are introduced.
- With palette-level migration (see Clarifications), typography follows the component library's standard system, bundled locally (FR-004); the plan names the font package and records its size cost against FR-011.
- The design layer lives as proposed under `src/design/` (theme + atoms + molecules + organisms, one public surface); the plan may refine internal layout, but the single-public-surface rule (FR-010) stands.
- The component library decision — Material UI as the chosen, mature component system — is a product decision fixed by this spec (per constitution, technology stack is pinned per feature by specify/plan); exact packages and versions are selected and justified in the plan, including the bundle-delta measurement.
- The v1 feature (`specs/001-plant-care-app/`) is kept untouched as the behavioral reference of record for parity checks.
- v1 delivered-asset baseline is 385 KB (measured from `dist/` on 2026-12-09); the plan re-measures and records the migration's delta.
