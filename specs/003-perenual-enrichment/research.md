# Research: Perenual Plant Enrichment

**Feature**: `003-perenual-enrichment` | **Date**: 2026-12-10

**Scope**: Perenual species details and care guides only. The user explicitly removed FAQ integration after research found no official FAQ API contract. No real credential was requested or used during research.

## R1 — Provider, entitlement, and reduced scope

**Decision**: Use Perenual for species search, species details, and care guides. FAQ integration is out of scope. The [pricing page](https://www.perenual.com/subscription-api-pricing) advertises a free Personal plan with 100 requests/day and species/care-guide access for species IDs 1–3000. The [API reference](https://www.perenual.com/docs/api) also labels care guides “Supreme User,” so actual authenticated Personal entitlement remains an opt-in live validation gate rather than an assumed fact. No paid upgrade is required by the plan.

**Rationale**: Species and care-guide endpoints have documented routes and example responses, making the reduced feature implementable. Account-tier ambiguity can be tested safely with the user's credential before release; failure must produce a visible access state and preserve bundled behavior.

**Alternatives considered**: Pause all integration until an FAQ API appears (initially selected, then explicitly superseded by the user); link to human-readable FAQ pages (rejected because FAQs are now excluded); switch providers (rejected: species and care-guide documentation is sufficient for the reduced scope); assume free-tier access without a live check (rejected: documentation is contradictory).

## R2 — Verified species and care-guide contracts

**Decision**: Use only these documented HTTPS GET operations, authenticated by a `key` query parameter:

- **Species search**: `https://www.perenual.com/api/v2/species-list`, with `q` and optional `page`. The response envelope contains `data[]` and pagination metadata. Relevant item fields are integer `id`, `common_name`, `scientific_name[]`, nullable `other_name[]`, and taxonomy fields. Ignore images and unrelated filters.
- **Species details**: `https://www.perenual.com/api/v2/species/details/{id}`. Relevant fields include names, `family`, `origin[]`, `type`, `cycle`, `watering`, `watering_general_benchmark`, `sunlight[]`, `description`, and `care_level`.
- **Care guides**: `https://www.perenual.com/api/species-care-guide-list`, with `species_id` and optional `page`. Response `data[]` contains `species_id`, names, and `section[]` entries with `id`, `type`, and prose `description`.

Validate every response defensively. Treat unknown fields as ignorable, required identifiers/names as mandatory, and optional descriptive fields as nullable or absent. Empty guide `data[]` is a valid no-guide result. No FAQ route, parser, model, or UI will be implemented.

For scheduling, accept only a structured `watering_general_benchmark` whose unit is `days` and whose value is one integer in the domain range 1–120. A range, prose, missing value, or another unit is not an exact recurring interval and uses the generic fallback instead. Care-guide prose never supplies numeric intervals.

**Rationale**: Species IDs and names support deterministic matching; details and guide sections provide the requested textual content. The provider documentation gives examples rather than formal schemas, includes malformed JSON, and does not guarantee nullability, so runtime validation is necessary. Restricting numeric scheduling to exact structured day values avoids inventing precision.

**Alternatives considered**: Calling guessed FAQ routes or scraping the FAQ finder (rejected and out of scope); trusting examples without validation (rejected: malformed/incomplete documents); converting ranges or guide prose into exact intervals (rejected by clarification); fetching every result page automatically (rejected: unnecessary quota use).

## R3 — Browser transport, errors, and live validation

**Decision**: Use direct native browser fetch with a 10-second timeout and no runtime HTTP dependency. Require an opt-in live browser smoke test before release. No-key probes of the documented endpoints returned HTTP 400 JSON `{ "message": "Missing API Key." }` and included `Access-Control-Allow-Origin: *` for a test origin. This verifies only unauthenticated error behavior, not authenticated CORS or success responses. The docs provide browser JavaScript examples but no explicit CORS guarantee, general error/status table, invalid-key contract, quota-exhaustion status, retry headers, or reset timing.

The adapter will use sanitized internal error categories for invalid credential, forbidden content, quota, offline, timeout, network/browser failure, not found, service failure, and invalid response. Expected HTTP mappings are testable adapter policy, not claims of verified provider behavior: 401 invalid credential, 403 forbidden, 429 quota, and other 5xx service failure. A 400/401/403/429 response must never be retried automatically. The live smoke test records actual provider behavior and any mismatch becomes a failing adapter test before correction.

**Rationale**: Direct browser access is plausible but not fully proven. Deterministic simulated tests can prove app behavior while one manual live check validates the provider without exposing a credential. Raw errors and URLs must remain outside diagnostics because authentication appears in the query string.

**Alternatives considered**: Declaring authenticated CORS and quota behavior verified from no-key probes (rejected: insufficient evidence); adding a proxy (rejected by scope); using live requests in automated tests (rejected: secret/quota/nondeterminism); automatic retries (rejected: quota amplification); exposing raw fetch errors (rejected: possible credential leakage).

## R4 — Existing application integration and compatibility

**Decision**: Keep provider-specific transport in `perenual.ts`, pure validation/mapping in `perenual-mapping.ts`, and orchestration in the existing `enrichment.ts`; do not expand `CareInfoPort` into a speculative multi-provider framework. Split bundled and Perenual cache access/rendering by source because the current newest-across-sources behavior would hide one source and an existing bundled row would prevent external retrieval. Add optional record fields without new Dexie stores or indexes, so database version 1 remains compatible. Filter species operations by catalog origin so external-only rows neither suppress first-run bundled seeding nor change bundled-only search expectations.

Reuse Settings for credential controls, but fix whole-row reminder saves to preserve unrelated settings through narrow patches or complete existing-state merges. Extend backup format to version 2 with only the external species definitions referenced by exported plants; accept version 1 backups unchanged, keep settings and all caches out of backups, and restore version 2 external species before resolving plant references in the same import transaction. Persist external identity on snapshots as well as species matches, and invalidate only the old Perenual snapshot when a match changes.

**Rationale**: The current `CareInfoRow` key and `"perenual"` source value already support separate source snapshots, but current service/UI selection must be source-aware. Existing settings defaults provide a safe opt-in migration. Existing backup v1 excludes settings/species/cache and strictly rejects other versions, so explicit v2/v1 compatibility is required to keep external-only plants intact without weakening old backup support. Non-indexed additive fields avoid an unnecessary database migration. Narrow settings writes prevent the existing reminder controls from accidentally erasing a saved credential.

**Alternatives considered**: A parallel external-plant model (rejected: existing species lookups and plant references would need duplication); a Dexie version bump without indexes/stores (rejected: unnecessary); exporting the whole species table or cached provider responses (rejected: backup bloat and unnecessary external-content redistribution); accepting only backup v2 (rejected: breaks existing backups); runtime service-worker caching of authenticated responses (rejected: credential/content leakage and uncontrolled caching).

## R5 — Credential lifecycle and request privacy

**Decision**: Reuse the settings store for the personal Perenual credential and add an explicit enrichment-enabled preference that defaults to false. Keep the credential on the current device, exclude settings from plant export/import, and pass the credential only to the Perenual adapter. Use masked credential entry and separate actions for disabling enrichment and removing the credential. Validate a new credential before replacing a known-good saved credential.

**Rationale**: This satisfies the personal single-user threat model without introducing a backend. A client-side credential cannot be secret from the device owner or browser developer tools, so the app must not claim otherwise; the achievable protections are exclusion from source control, backups, exports, logs, errors, attribution, and test fixtures. Request construction and caught errors must be sanitized because provider authentication in a query parameter can otherwise leak through logged URLs. External requests carry only botanical/common search terms and external species identifiers, never plant nicknames, locations, schedules, or history.

**Alternatives considered**: A shared credential compiled into the PWA (rejected: publicly extractable and shared quota); a hosted proxy (rejected by the specification and unnecessary for a personal app); storing the credential in the exported collection (rejected: credential disclosure); saving a replacement before validation (rejected: a typo would destroy a working configuration).

## R6 — Cache consistency, quota protection, and observable failures

**Decision**: Keep the bundled snapshot and Perenual snapshot as separately attributed cache entries for the same local species. Cache only validated responses; retrieve from cache on subsequent plant views; fetch again only on explicit refresh. Coordinate concurrent requests for the same operation with a single-flight promise. Commit a refreshed snapshot only after species details and guide responses both validate; an empty guide list is valid, while a failed/malformed response aborts the write and preserves the last good snapshot. Surface credential, offline, timeout, service, quota, no-match, and missing-guide states with specific messages. Emit one structured diagnostic event per underlying provider-I/O or persistent-mutation operation at its terminal outcome, containing operation, local/external species identity where applicable, outcome, safe error/status code, timestamp, and a fixed actionable next-action code—never credential, request URL, search text, raw body, or personal plant data. Cache-only/disabled reads update the UI without log spam.

**Rationale**: This meets offline and last-good requirements, avoids duplicate requests under repeated rendering, and protects the limited personal request quota. Separate source entries prevent external content from silently replacing bundled advice. Validation-before-write prevents failed refreshes from destroying useful cached content.

**Alternatives considered**: Automatic time-based background refresh (rejected: unnecessary quota consumption and background activity); newest-row-wins across sources (rejected: hides bundled advice); writing cache per endpoint as responses arrive (rejected: failed requests can destroy the last good snapshot); silent fallback (rejected by constitution principle V).

## R7 — External-only species and scheduling

**Decision**: Represent an added external-only species as a local catalog record retaining its Perenual identifier, so existing plant-to-species references and detail queries continue to work. Its generic baseline is watering every 14 days with no other recurring activities. Show the watering interval for editing and require confirmation before saving. If the provider supplies one exact validated day interval, use it as the proposed watering value and label it externally supplied; otherwise use and label the generic 14-day value. Do not derive numeric intervals from ranges or prose. Never recalculate an existing plant's activities during matching, enrichment, or refresh. Persist the external species and new plant in one transaction.

**Rationale**: Reusing the existing species relationship avoids a parallel plant model. The clarified 14-day generic plan matches the app's existing conservative unknown-species default and makes uncertainty explicit. Persisting the provider identifier makes later refreshes deterministic. Transactional creation prevents a plant referencing a species that was not saved.

**Alternatives considered**: Mapping watering adjectives, ranges, or prose to numeric intervals (rejected: unsupported precision); requiring users to construct every schedule from scratch (rejected: clarified default is simpler); adding external species without a local species record (rejected: breaks existing plant/species lookups and portable collection restoration); automatic schedule updates (explicitly out of scope).

## R8 — Test strategy and live validation boundary

**Decision**: Write failing tests before implementation at four levels: pure response parsing/matching/plan-proposal unit tests; adapter contract tests with injected fetch responses and sanitized errors; repository/export tests using fake IndexedDB; and component tests for settings, candidate selection, source-specific detail content, external search, and plan confirmation. Use recorded synthetic response fixtures containing no real credential. Run one opt-in manual smoke test with the user's credential only after automated tests pass; never place that credential in commands, files, test fixtures, or committed output.

The pre-feature baseline on 2026-12-10 is 27 test files / 146 tests passing, typecheck and lint passing, and production build passing with its existing chunk-size warning. These checks remain regression gates.

**Rationale**: Most behavior, including error and quota paths, must be deterministic and independent of the live provider. Injected transport makes request construction and error handling contract-testable. Existing plant schedules and exports are regression boundaries and require explicit tests.

**Alternatives considered**: Live API calls in the normal test suite (rejected: quota usage, nondeterminism, and secret exposure); component-only coverage (rejected: cannot prove parser, cache atomicity, or export safety); skipping real-provider validation (rejected: documented schemas and account-tier access still require an opt-in smoke check).

## R9 — Botanical matching and duplicate handling

**Decision**: Query Perenual with the bundled botanical name and compare normalized botanical/scientific names. Persist an automatic match only when exactly one distinct external species has an exact normalized botanical match. If several exact matches exist, or the provider returns only non-exact candidates, present those candidates for explicit user selection and persist the chosen external identifier. If there are no candidates, retain an unmatched state without creating a mapping. Cache candidates and the no-match outcome so repeated plant views do not repeat the lookup; only explicit match retry reopens match resolution. For external search results, mark an entry as a likely bundled duplicate when its external identifier is already attached to a local species or its normalized botanical name exactly matches a local botanical name; selecting that result focuses the existing species flow rather than creating an unexplained duplicate. Changing a confirmed match and clearing the old Perenual-only snapshot occur in one transaction so content from the previous identity can never be shown under the new one.

**Rationale**: Exact botanical identity is deterministic for common cases, while the clarified candidate picker resolves synonym and naming variation without pretending uncertainty is a match. Persisting confirmed candidates and no-match outcomes prevents repeated remote matching and accidental identity drift.

**Alternatives considered**: Always choosing the first provider result (rejected: unsafe identity assumption); requiring manual selection for every species (rejected: needless friction for unambiguous exact matches); fuzzy similarity scores with automatic thresholds (rejected: opaque false-match risk and unnecessary complexity); repeating no-match searches on every view (rejected: quota waste).

## R10 — Content rendering boundary

**Decision**: Render provider species details and guide sections as plain text through existing typography components. Ignore remote image fields and do not render provider-supplied HTML in this feature. Attribute the snapshot to Perenual with a public provider/source reference that contains no credential, plus the original retrieval timestamp. Display species details and care guides independently so an empty guide result does not hide available species details.

**Rationale**: Plain text preserves provider content without an HTML sanitization dependency or script-injection surface. Avoiding remote images prevents incidental third-party image requests and unbounded offline media caching, neither of which is required by the specification. Independent sections give precise empty states and preserve partial value.

**Alternatives considered**: Rendering provider HTML directly (rejected: injection risk); adding an HTML sanitizer and remote-image cache (rejected: new complexity outside the requested scope); combining all content into one generic tips string (rejected: loses the requested species/guide structure).
