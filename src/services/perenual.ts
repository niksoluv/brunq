/**
 * Perenual native-fetch adapter (003 T014, contracts/perenual-adapter.md).
 *
 * The fixed HTTPS origin/routes and the sanitized error contract live here;
 * the fetch transport is always injected, so callers (and tests) decide the
 * transport and this module never touches the network, persistence, or the
 * service-worker runtime cache on its own. Every public operation runs one
 * overall AbortController deadline. Provider payloads are validated by the
 * pure layer in ./perenual-mapping. Errors expose only an operation, an
 * error code, an optional numeric status, and a fixed safe message — never
 * the credential, the authenticated URL, raw bodies, or original error text.
 */
import type { CareGuideSection, PerenualSpeciesDetails } from "../data/db";
import {
  mapSpeciesDetails,
  parseCareGuidePage,
  parseSpeciesListPage,
  type CareGuidePage,
  type SpeciesSearchPage,
} from "./perenual-mapping";

export type { SpeciesSearchPage } from "./perenual-mapping";

export const PERENUAL_ORIGIN = "https://www.perenual.com";

/** data-model.md §1 — one overall 10-second deadline per public operation. */
export const DEFAULT_DEADLINE_MS = 10_000;

export type PerenualOperation =
  | "validateCredential"
  | "searchSpecies"
  | "getSpeciesDetails"
  | "getCareGuides";

/** Sanitized failure categories (contracts/perenual-adapter.md). */
export type PerenualErrorCode =
  | "unconfigured"
  | "invalidCredential"
  | "forbidden"
  | "quota"
  | "badRequest"
  | "notFound"
  | "timeout"
  | "network"
  | "service"
  | "invalidResponse";

/** Fixed user-safe message per code — value/URL/body fragments never enter. */
const SAFE_MESSAGES: Record<PerenualErrorCode, string> = {
  unconfigured: "Add your Perenual credential in Settings before using enrichment.",
  invalidCredential: "Perenual rejected this credential. Validate or replace your key in Settings.",
  forbidden: "Perenual denied access — the plan may not include this content.",
  quota: "The Perenual quota is used up. Cached content stays available.",
  badRequest: "Perenual rejected the request. Try again or refine the search.",
  notFound: "Perenual has no entry for this species.",
  timeout: "Perenual did not respond in time. Try again.",
  network: "Perenual is unreachable. Check the connection and try again.",
  service: "Perenual has a service problem. Try again later.",
  invalidResponse: "Perenual returned data the app could not read.",
};

export class PerenualError extends Error {
  readonly code: PerenualErrorCode;
  readonly operation: PerenualOperation;
  readonly status?: number;

  constructor(
    code: PerenualErrorCode,
    operation: PerenualOperation,
    status?: number,
  ) {
    super(SAFE_MESSAGES[code]);
    this.name = "PerenualError";
    this.code = code;
    this.operation = operation;
    if (status !== undefined) {
      this.status = status;
    }
  }
}

/** Transport seam — always injected (in production: the global fetch). */
export type PerenualFetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface PerenualClient {
  validateCredential(credential: string): Promise<void>;
  searchSpecies(credential: string, query: string): Promise<SpeciesSearchPage>;
  getSpeciesDetails(
    credential: string,
    externalId: number,
  ): Promise<PerenualSpeciesDetails>;
  getCareGuides(credential: string, externalId: number): Promise<CareGuideSection[]>;
}

interface AdapterDeps {
  fetch: PerenualFetch;
  deadlineMs: number;
}

const LIST_ROUTE = "/api/v2/species-list";
const DETAILS_ROUTE = "/api/v2/species/details";
const GUIDE_ROUTE = "/api/species-care-guide-list";

export function createPerenualClient(deps: {
  fetch: PerenualFetch;
  deadlineMs?: number;
}): PerenualClient {
  const adapter: AdapterDeps = {
    fetch: deps.fetch,
    deadlineMs: deps.deadlineMs ?? DEFAULT_DEADLINE_MS,
  };
  return {
    validateCredential(credential) {
      requireConfigured(credential, "validateCredential");
      const url = listUrl(credential, undefined);
      return withinDeadline(adapter, "validateCredential", async (signal) => {
        const raw = await fetchJson(adapter, "validateCredential", url, signal);
        mapThrough("validateCredential", () => {
          const page = parseSpeciesListPage(raw);
          requireRequestedPage(page, 1);
        });
      });
    },
    searchSpecies(credential, query) {
      requireConfigured(credential, "searchSpecies");
      const url = listUrl(credential, query.trim());
      return withinDeadline(adapter, "searchSpecies", async (signal) => {
        const raw = await fetchJson(adapter, "searchSpecies", url, signal);
        return mapThrough("searchSpecies", () => {
          const page = parseSpeciesListPage(raw);
          requireRequestedPage(page, 1);
          return page;
        });
      });
    },
    getSpeciesDetails(credential, externalId) {
      requireConfigured(credential, "getSpeciesDetails");
      requireSpeciesId(externalId, "getSpeciesDetails");
      const url = createUrl(`${DETAILS_ROUTE}/${externalId}`, { key: credential });
      return withinDeadline(adapter, "getSpeciesDetails", async (signal) => {
        const raw = await fetchJson(adapter, "getSpeciesDetails", url, signal);
        return mapThrough("getSpeciesDetails", () =>
          mapSpeciesDetails(raw, externalId),
        );
      });
    },
    getCareGuides(credential, externalId) {
      requireConfigured(credential, "getCareGuides");
      requireSpeciesId(externalId, "getCareGuides");
      return withinDeadline(adapter, "getCareGuides", async (signal) => {
        // Every declared page runs inside the ONE overall deadline: page 1
        // declares the total page count and the loop simply walks them, so a
        // deadline aborts all remaining pages.
        const first = await guidePage(adapter, credential, externalId, 1, signal);
        const sections = [...first.sections];
        for (let page = 2; page <= first.lastPage; page += 1) {
          const next = await guidePage(adapter, credential, externalId, page, signal);
          sections.push(...next.sections);
        }
        return sections;
      });
    },
  };
}

/* ------------------------------------------------------------------ */
/* request construction (URLs are built, never logged)                 */
/* ------------------------------------------------------------------ */

function createUrl(path: string, params: Record<string, string>): string {
  const url = new URL(PERENUAL_ORIGIN + path);
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value);
  }
  return url.toString();
}

function listUrl(credential: string, query: string | undefined): string {
  return createUrl(LIST_ROUTE, {
    key: credential,
    page: "1",
    ...(query !== undefined ? { q: query } : {}),
  });
}

/* ------------------------------------------------------------------ */
/* guards, deadline, and sanitized failures                            */
/* ------------------------------------------------------------------ */

function requireConfigured(credential: string, operation: PerenualOperation): void {
  if (typeof credential !== "string" || credential.trim().length === 0) {
    throw new PerenualError("unconfigured", operation);
  }
}

/**
 * Rejects non-positive/non-integer local species IDs BEFORE a route is built.
 * Reuses the sanitized "badRequest" code for these invalid LOCAL arguments
 * (orchestrator misuse); it is never emitted for a real HTTP 400 response,
 * which maps to "badRequest" in statusError below without a request problem.
 */
function requireSpeciesId(externalId: number, operation: PerenualOperation): void {
  if (!Number.isInteger(externalId) || externalId < 1) {
    throw new PerenualError("badRequest", operation);
  }
}

/** A page must claim the page the adapter requested (inconsistent → invalid). */
function requireRequestedPage<T extends { currentPage: number }>(
  page: T,
  requested: number,
): void {
  if (page.currentPage !== requested) {
    throw new Error("response.current_page does not match the requested page.");
  }
}

async function withinDeadline<T>(
  deps: AdapterDeps,
  operation: PerenualOperation,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), deps.deadlineMs);
  try {
    return await run(controller.signal);
  } catch (error: unknown) {
    if (error instanceof PerenualError) throw error;
    // An abort means the overall deadline fired; anything else came from the
    // transport itself (including possible browser/CORS blocking).
    if (controller.signal.aborted) {
      throw new PerenualError("timeout", operation);
    }
    throw new PerenualError("network", operation);
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(
  deps: AdapterDeps,
  operation: PerenualOperation,
  url: string,
  signal: AbortSignal,
): Promise<unknown> {
  const response = await deps.fetch(url, { method: "GET", signal });
  if (!response.ok) {
    throw statusError(operation, response.status);
  }
  try {
    return await response.json();
  } catch {
    throw new PerenualError("invalidResponse", operation);
  }
}

function statusError(operation: PerenualOperation, status: number): PerenualError {
  const code: PerenualErrorCode =
    status === 401
      ? "invalidCredential"
      : status === 403
        ? "forbidden"
        : status === 429
          ? "quota"
          : status === 400
            ? "badRequest"
            : status === 404
              ? "notFound"
              : "service";
  return new PerenualError(code, operation, status);
}

/** Payload problems from the pure layer all leave as sanitized invalidResponse. */
function mapThrough<T>(operation: PerenualOperation, parse: () => T): T {
  try {
    return parse();
  } catch {
    throw new PerenualError("invalidResponse", operation);
  }
}

async function guidePage(
  deps: AdapterDeps,
  credential: string,
  externalId: number,
  page: number,
  signal: AbortSignal,
): Promise<CareGuidePage> {
  const url = createUrl(GUIDE_ROUTE, {
    key: credential,
    species_id: String(externalId),
    page: String(page),
  });
  const raw = await fetchJson(deps, "getCareGuides", url, signal);
  return mapThrough("getCareGuides", () => {
    const parsed = parseCareGuidePage(raw, externalId);
    requireRequestedPage(parsed, page);
    return parsed;
  });
}
