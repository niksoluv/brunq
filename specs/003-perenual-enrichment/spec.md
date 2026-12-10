# Feature Specification: Perenual Plant Enrichment

**Feature Branch**: `Not created`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Integrate Perenual plant species and care-guide information as optional online enrichment for the existing local-first plant-care app, while preserving the bundled catalog and offline fallback. FAQ integration is excluded."

## Clarifications

### Session 2026-12-10

- Q: When several Perenual species could match a bundled plant, what should the app do? → A: Show the possible matches, let the user select the correct species, and remember that choice for future retrievals (Option A).
- Q: What starting care plan should an external-only species receive when Perenual provides no usable numeric intervals? → A: Propose watering every 14 days only, editable before saving; add no other recurring activities by default, though the user can add them manually (Option A).
- Q: How should we handle FAQs given that Perenual has no documented FAQ API? → A: Initially pause the feature; subsequently superseded by the following scope decision.
- Q: Should the feature proceed without FAQ integration? → A: Yes. Remove FAQs from this feature and integrate Perenual species details and care guides only.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - View richer care guidance (Priority: P1)

A plant owner connects their personal Perenual account, opens a known plant, and sees externally maintained species details and care-guide sections alongside the existing bundled advice.

**Why this priority**: This delivers the requested richer care information while preserving every existing plant, care plan, and offline capability. It is the smallest complete enrichment journey.

**Independent Test**: With a valid personal credential and a species known to have species details and a care guide, enable enrichment and open that plant. Verify that all available external content is readable, attributed, dated, and does not alter the plant's existing schedule.

**Acceptance Scenarios**:

1. **Given** enrichment is disabled and the user has a valid personal credential, **When** the user enters the credential and enables enrichment, **Then** the connection is validated and external information becomes available without changing existing care plans.
2. **Given** a bundled species has an unambiguous external match with both requested content types, **When** the user opens its plant detail, **Then** the user can read its species overview and available care-guide sections with source attribution and retrieval time.
3. **Given** several external species could match a bundled species, **When** the user opens its plant detail, **Then** the app presents the possible matches without retrieving species-specific guidance until the user selects one, then remembers the selected match for future retrievals.
4. **Given** a bundled species has no external match, **When** the user opens its plant detail, **Then** the app explains that no external match is available and continues showing bundled advice.
5. **Given** an external match has no care guide, **When** the user opens its plant detail, **Then** available species details remain visible and the missing guide has a specific empty-state message.

---

### User Story 2 - Keep advice available offline and during failures (Priority: P2)

A plant owner can revisit previously retrieved external guidance when offline, when their credential stops working, or when the external service is unavailable or rate-limited.

**Why this priority**: Enrichment must not undermine the app's local-first promise. Cached guidance and visible failure states make the external dependency safe and useful in everyday conditions.

**Independent Test**: Enrich a plant successfully, disconnect from the network, and reopen it. Repeat with simulated invalid credentials, service failure, and quota exhaustion. Verify that the last good information remains readable, each condition is explained, and bundled plant care remains usable.

**Acceptance Scenarios**:

1. **Given** a plant has cached external information, **When** the user reopens it offline, **Then** the cached species details and guides remain readable with their original source and retrieval time.
2. **Given** a plant has cached external information and a refresh fails, **When** the failure is reported, **Then** the last successful cached information remains unchanged and bundled advice remains available.
3. **Given** a plant has never been enriched and external information is unavailable, **When** the user opens it, **Then** the app shows a specific unavailable message and the bundled information instead of an indefinite loading state.
4. **Given** the external service reports that the request quota is exhausted, **When** the user continues using the app, **Then** the app reports the limitation, avoids repeated automatic retries, and keeps local features available.

---

### User Story 3 - Discover species beyond the bundled catalog (Priority: P3)

A plant owner searches the external species catalog by common or botanical name, inspects the resulting species information and guidance, and adds a species that is not bundled with the app.

**Why this priority**: This expands the app's plant coverage after the core enrichment and resilience behaviors are established. It provides independent value for owners whose plants are absent from the bundled catalog.

**Independent Test**: With enrichment configured, search for an external species absent from the bundled catalog, inspect its details and guides, confirm its starting care plan, and add it. Verify that it appears in the collection and retains its external identity for future information retrieval.

**Acceptance Scenarios**:

1. **Given** external access is enabled, **When** the user searches by a common or botanical name, **Then** matching external species are shown and distinguished from species already known to the bundled catalog.
2. **Given** an external search result, **When** the user selects it, **Then** the user can inspect its available species details and care guides before deciding to add it.
3. **Given** an external-only species has usable scheduling characteristics, **When** the user adds it, **Then** the proposed starting care plan identifies externally supplied values and requires the user's confirmation.
4. **Given** an external-only species lacks usable scheduling intervals, **When** the user adds it, **Then** the app proposes a clearly labeled generic plan containing only watering every 14 days, allows the user to edit that interval before saving, and adds no other recurring activities by default.
5. **Given** external discovery is disabled or unavailable, **When** the user searches for a species, **Then** bundled search remains available and the external search status is explained without preventing local plant creation.

---

### Edge Cases

- Multiple external species share a name or the botanical name is a synonym: the app presents the possible matches, waits for the user's selection, and remembers that confirmed match instead of silently choosing an uncertain identity.
- Species details exist without care-guide sections, or a guide response is empty: available content is shown and the missing content type is identified individually.
- A response is incomplete or cannot be understood: the failure is visible and cannot overwrite the last successful cached snapshot.
- A credential is invalid, revoked, or removed: external requests stop, the user is told how to restore access, and local data remains available.
- The external quota is exhausted: cached content remains readable and repeated views do not trigger an automatic retry loop.
- The device is offline with no cached external content: bundled advice and plant management remain functional.
- A user disables enrichment after caching content: future external requests stop while existing cached content remains readable.
- An externally discovered species duplicates a bundled species: the app identifies the likely duplicate instead of creating an unexplained duplicate catalog entry.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to enter a personal external-service credential, explicitly enable enrichment, and receive a visible connection-validation result before external content is requested during normal plant viewing.
- **FR-002**: The personal credential MUST be stored only on the user's device, masked during entry and subsequent display, replaceable, and removable by the user.
- **FR-003**: The credential MUST NOT appear in plant exports, backups, logs, error messages, source attribution, test fixtures, or other user-visible content.
- **FR-004**: The app MUST NOT make external requests while enrichment is disabled, no credential is configured, or the device is known to be offline.
- **FR-005**: External requests MUST include only the species names, external species identifiers, and search terms needed for the requested information; plant display names, locations, schedules, care history, and other personal records MUST NOT be transmitted.
- **FR-006**: The app MUST match bundled species to external species using botanical identity. When several candidates are possible, it MUST present them for user selection and remember the selected external identifier for future retrievals; it MUST NOT automatically choose among ambiguous candidates.
- **FR-007**: For a confirmed match, users MUST be able to view available external species details and care-guide sections separately from bundled advice.
- **FR-008**: Every externally sourced information snapshot MUST display its source and original retrieval time, including when viewed offline.
- **FR-009**: Successful external species matches and information snapshots MUST be cached on the device for later viewing without connectivity.
- **FR-010**: Reopening a plant with cached external information MUST use that cache without another external request; users MUST be able to request an explicit refresh.
- **FR-011**: A failed, incomplete, or unreadable refresh MUST NOT replace the last successful cached snapshot.
- **FR-012**: Invalid credentials, unavailable service, exhausted quota, absent matches, and missing content types MUST each produce a specific visible state without blocking bundled advice or plant management.
- **FR-013**: Users MUST be able to search the external species catalog by common or botanical name when enrichment is enabled.
- **FR-014**: External search results MUST distinguish likely bundled-catalog duplicates from external-only species and allow users to inspect available information before adding a plant.
- **FR-015**: Users MUST be able to add an external-only species to their collection while retaining its external identity for subsequent information retrieval.
- **FR-016**: Before an external-only species is added, users MUST review and be able to edit its starting care plan; externally supplied scheduling values and generic defaults MUST be clearly distinguished.
- **FR-017**: The app MUST NOT infer precise recurring intervals from unstructured external guidance. When usable intervals are unavailable, it MUST propose a clearly labeled generic plan containing only watering every 14 days, allow the user to edit that interval before saving, and add no other recurring activities by default; users may add other activities manually.
- **FR-018**: External enrichment, refreshes, and external-only catalog additions MUST NOT alter schedules for existing plants.
- **FR-019**: Users MUST be able to disable enrichment and remove their credential independently; doing so MUST stop future external requests, preserve existing cached information, and leave the bundled catalog usable.

### Key Entities *(include if feature involves data)*

- **External Connection Preference**: Whether enrichment is enabled, the protected personal credential, and the latest connection status. It belongs to the current device and is never part of plant backups.
- **External Species**: A provider-maintained species identity with external identifier, common and botanical names, available descriptive attributes, and its relationship to a bundled species. Ambiguous relationships become confirmed only through user selection, and the selected external identifier is retained for future retrievals.
- **Care Guide**: A collection of source-attributed guidance sections associated with one external species, such as watering, sunlight, or pruning guidance.
- **Enrichment Snapshot**: The last successful species details and guides retrieved for a species, including source, retrieval time, completeness state, and cache availability.
- **Starting Care Plan Proposal**: The editable initial schedule presented when adding an external-only species, identifying which values came from external data and which are generic defaults. Without usable external intervals, the generic proposal contains only 14-day watering and no other default recurring activities.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user with a valid personal credential can enable enrichment and view attributed species details and care guidance for a known matched plant within 3 minutes.
- **SC-002**: 100% of externally sourced content views include visible source attribution and a retrieval time.
- **SC-003**: For 100% of previously enriched species in the acceptance test set, all successfully cached species details and guides remain readable with connectivity disabled.
- **SC-004**: In 100% of tested invalid-credential, unavailable-service, exhausted-quota, no-match, and partial-content scenarios, the user receives a specific visible state and existing plant schedules remain unchanged.
- **SC-005**: Across 20 consecutive openings of an unchanged enriched plant, no more than the initial retrieval occurs unless the user explicitly requests a refresh.
- **SC-006**: In at least 90% of representative successful-match tests, a user can find an external-only species, review its available information, and add it with a confirmed starting care plan within 3 minutes.
- **SC-007**: Security and export tests find zero occurrences of the personal credential in exports, backups, logs, error messages, source attribution, or test fixtures.

## Assumptions

- The user has created a Perenual account and can obtain a personal credential authorized for species and care-guide access.
- The selected account tier permits the required content within its species eligibility and request-quota limits; actual authenticated access and browser behavior will be verified in an opt-in live smoke test before the feature is considered complete.
- This is a personal, single-user application: each user supplies their own credential, and no shared credential or hosted credential service is required.
- External content is accepted in the language supplied by the provider; translation is not part of this feature.
- Cached external information remains available until it is refreshed, application data is cleared, or the user explicitly removes it; retrieval time communicates staleness.
- The bundled catalog remains available and remains the baseline for existing plant schedules.
- External species discovery includes the ability to add external-only plants after the user confirms an editable starting care plan.
- Provider availability, attribution requirements, and quota restrictions may change; the app must preserve local functionality when external access is unavailable.

## Out of Scope

- FAQ database integration, including inline or cached FAQs, until Perenual publishes an official FAQ API contract.
- Plant identification from photographs.
- Pest, disease, and hardiness-map databases.
- Automatic schedule changes for existing plants based on external content.
- Translation or editorial rewriting of provider content.
- Multi-user credential management, shared credentials, or a hosted proxy service.
- Commercial redistribution of external content.
