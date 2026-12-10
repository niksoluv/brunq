# Contract: Perenual Adapter

**Feature**: `003-perenual-enrichment` | **Status**: Design complete

Defines the provider boundary. UI, repositories, and domain scheduling never consume raw provider responses. Implementation is TypeScript/native fetch with injected transport for tests; no new dependency.

## Public operations

```ts
interface PerenualClient {
  validateCredential(credential: string): Promise<void>;
  searchSpecies(credential: string, query: string): Promise<SpeciesSearchPage>;
  getSpeciesDetails(credential: string, externalId: number): Promise<PerenualSpeciesDetails>;
  getCareGuides(credential: string, externalId: number): Promise<CareGuideSection[]>;
}
```

`SpeciesSearchPage` contains validated `ExternalSpeciesSummary[]`, `currentPage`, `lastPage`, and `total`. Search intentionally retrieves only page 1; the UI shows result count/refine-search guidance rather than automatically fetching more pages.

`PerenualSpeciesDetails` and `CareGuideSection` use the shapes in [data-model.md](../data-model.md). No FAQ operation exists in this feature.

## HTTPS requests

| Operation | Route | Query besides credential |
|---|---|---|
| Validate | `GET https://www.perenual.com/api/v2/species-list` | `page=1`; a valid paginated array response proves basic access. |
| Search | `GET .../api/v2/species-list` | `page=1`, `q=<trimmed query>`; no filters or personal data. |
| Details | `GET .../api/v2/species/details/{positiveIntegerId}` | None. |
| Guides | `GET .../api/species-care-guide-list` | `species_id=<id>`, `page=<n>`; retrieve all declared pages for the selected species. |

- The origin and routes are fixed constants; callers cannot supply arbitrary URLs.
- Authentication uses the documented `key` query parameter. Construct URLs without logging them.
- Send only species search terms and external IDs. Never send plant display name, location, activities, notes, care history, or settings beyond the credential.
- Require a successful status and JSON response. Validate identifiers, names, arrays, pagination, and selected-species identity. Ignore unknown fields and images.
- Guide `data: []` is valid. Inconsistent pagination, wrong-species entries, malformed required fields, or non-JSON responses are `invalidResponse` failures.

## Timeout and execution

- Each public adapter operation has one overall 10-second deadline, including all pages of guide retrieval. `AbortController` and timer cleanup cover the whole sequence; a deadline aborts the remaining pages and performs no cache write.
- Calls are explicit and single-flight at the enrichment-service layer. The adapter itself does not retry, write storage, or schedule retries.
- No authenticated request/response is added to service-worker runtime caching.

## Sanitized failure contract

```ts
type PerenualErrorCode =
  | "unconfigured"       // empty credential; no request
  | "invalidCredential"  // adapter policy for HTTP 401
  | "forbidden"          // adapter policy for HTTP 403 / plan restriction
  | "quota"              // adapter policy for HTTP 429
  | "badRequest"         // HTTP 400 not otherwise classified
  | "notFound"           // HTTP 404
  | "timeout"            // abort deadline
  | "network"            // fetch rejection, including possible browser/CORS blocking
  | "service"            // other non-success statuses, including 5xx
  | "invalidResponse";   // malformed/unexpected payload
```

`PerenualError` exposes only `code`, `operation`, optional numeric HTTP `status`, and a fixed user-safe message. It MUST NOT contain the credential, authenticated URL, raw provider body, headers, response object, or original error text. Diagnostics may log only operation, safe status/code, local/external species ID supplied by the orchestrator, outcome, and timestamp.

The documented no-key response is HTTP 400 `{ "message": "Missing API Key." }`; other status mappings above are adapter policy until confirmed by the live smoke test. A live mismatch requires a failing contract test before changing mapping.

## Attribution and scheduling

- Snapshot attribution is `Perenual`, public URL `https://www.perenual.com/`, and the orchestrator's completion timestamp.
- Species details expose an exact `wateringIntervalDays` only for a structured `watering_general_benchmark` with unit `days` and one integer value 1–120. Ranges/prose/other units yield no interval.
- Guide descriptions remain plain text and never become schedule intervals.

## Required contract tests

1. Exact request route/query for each operation, with a runtime non-secret sentinel credential; no unrelated plant fields.
2. Search page-1-only behavior; complete guide-page retrieval and wrong-species rejection.
3. Valid minimal/nullable fields, empty guides, malformed JSON/schema, and invalid benchmark cases.
4. 400/401/403/404/429/500, timeout, and fetch rejection map to safe codes/messages with no sentinel/URL/body leakage.
5. No retry and no storage/service-worker interaction.
6. Exact day interval accepted; ranges, prose, invalid units, and out-of-range values rejected for scheduling.
