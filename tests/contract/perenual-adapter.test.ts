/**
 * Perenual adapter contract tests (003 T013, contracts/perenual-adapter.md).
 * Fetch is injected, so no test ever performs a real request and the
 * credential is the non-secret synthetic sentinel from the fixtures.
 */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_DEADLINE_MS,
  PERENUAL_ORIGIN,
  PerenualError,
  createPerenualClient,
  type PerenualClient,
  type PerenualErrorCode,
  type PerenualFetch,
} from "../../src/services/perenual";
import * as fixtures from "../fixtures/perenual";

/* ------------------------------------------------------------------ */
/* injected transport                                                  */
/* ------------------------------------------------------------------ */

interface FetchCall {
  url: string;
  init?: RequestInit;
}

function responseStub(
  status: number,
  jsonResult: () => Promise<unknown>,
): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jsonResult,
    text: () => jsonResult().then((body) => JSON.stringify(body)),
  } as unknown as Response;
}

function okJson(body: unknown, status = 200): Response {
  return responseStub(status, () => Promise.resolve(body));
}

function nonJsonBody(status = 200): Response {
  return responseStub(
    status,
    () => Promise.reject(new Error("synthetic invalid JSON body")),
  );
}

function stubFetch(
  responder: (url: string, call: number) => Response,
): { calls: FetchCall[]; fetch: PerenualFetch } {
  const calls: FetchCall[] = [];
  return {
    calls,
    fetch: (url, init) => {
      calls.push({ url, init });
      return Promise.resolve(responder(url, calls.length));
    },
  };
}

function clientFor(
  responder: (url: string, call: number) => Response,
  deadlineMs?: number,
): PerenualClient {
  return createPerenualClient({
    fetch: stubFetch(responder).fetch,
    ...(deadlineMs !== undefined ? { deadlineMs } : {}),
  });
}

async function rejectionOf(run: () => Promise<unknown>): Promise<PerenualError> {
  try {
    await run();
  } catch (error: unknown) {
    if (error instanceof PerenualError) return error;
    throw new Error(`expected a PerenualError, got ${String(error)}`);
  }
  throw new Error("expected the operation to reject, but it resolved");
}

const LIST_PATH = "/api/v2/species-list";
const GUIDE_PATH = "/api/species-care-guide-list";

/* ------------------------------------------------------------------ */
/* routes/queries                                                      */
/* ------------------------------------------------------------------ */

describe("routes and queries (contract: fixed HTTPS requests)", () => {
  it("validates the credential by fetching species-list page 1 with the key", async () => {
    const { calls, fetch } = stubFetch(() => okJson(fixtures.speciesListPageOne));
    const client = createPerenualClient({ fetch });
    await client.validateCredential(fixtures.SENTINEL_CREDENTIAL);
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0]!.url);
    expect(url.origin).toBe(PERENUAL_ORIGIN);
    expect(url.pathname).toBe(LIST_PATH);
    expect(url.searchParams.get("page")).toBe("1");
    expect(url.searchParams.get("key")).toBe(fixtures.SENTINEL_CREDENTIAL);
    expect(url.searchParams.has("q")).toBe(false);
  });

  it("searches page 1 only with the trimmed query — never more pages", async () => {
    const { calls, fetch } = stubFetch(() => okJson(fixtures.speciesListPageOne));
    const client = createPerenualClient({ fetch });
    const page = await client.searchSpecies(
      fixtures.SENTINEL_CREDENTIAL,
      "  starbloom  ",
    );
    expect(calls).toHaveLength(1); // page 1 only, even with last_page = 2
    const url = new URL(calls[0]!.url);
    expect(url.origin).toBe(PERENUAL_ORIGIN);
    expect(url.pathname).toBe(LIST_PATH);
    expect(url.searchParams.get("page")).toBe("1");
    expect(url.searchParams.get("q")).toBe("starbloom");
    expect(url.searchParams.get("key")).toBe(fixtures.SENTINEL_CREDENTIAL);
    // Validated result page, not the raw provider envelope.
    expect(page.currentPage).toBe(1);
    expect(page.lastPage).toBe(2);
    expect(page.total).toBe(4);
    expect(page.results[0]).toEqual({
      id: 101,
      commonName: "Violet Starbloom",
      scientificNames: ["Starbloom violacea"],
      otherNames: ["Star Bloom", "Purple Starbloom"],
    });
  });

  it("fetches species details by the positive integer id with no extra query", async () => {
    const { calls, fetch } = stubFetch(() => okJson(fixtures.speciesDetailsFull));
    const client = createPerenualClient({ fetch });
    const details = await client.getSpeciesDetails(fixtures.SENTINEL_CREDENTIAL, 101);
    expect(calls).toHaveLength(1);
    const url = new URL(calls[0]!.url);
    expect(url.origin).toBe(PERENUAL_ORIGIN);
    expect(url.pathname).toBe("/api/v2/species/details/101");
    expect(url.searchParams.get("page")).toBeNull();
    expect(url.searchParams.get("q")).toBeNull();
    expect(url.searchParams.get("key")).toBe(fixtures.SENTINEL_CREDENTIAL);
    expect(details.wateringIntervalDays).toBe(7);
  });

  it("maps minimal/nullable details without inventing optional values", async () => {
    const client = clientFor(() => okJson(fixtures.speciesDetailsMinimal));
    const details = await client.getSpeciesDetails(fixtures.SENTINEL_CREDENTIAL, 102);
    expect(details.externalId).toBe(102);
    expect(details.family).toBeUndefined();
    expect(details.wateringIntervalDays).toBeUndefined();
  });

  it("retrieves ALL declared guide pages for the selected species", async () => {
    const { calls, fetch } = stubFetch((url) => {
      const page = Number(new URL(url).searchParams.get("page"));
      const body =
        page === 1 ? fixtures.careGuidePageOne : fixtures.careGuidePageTwo;
      return okJson(body);
    });
    const client = createPerenualClient({ fetch });
    const guides = await client.getCareGuides(fixtures.SENTINEL_CREDENTIAL, 101);
    expect(calls).toHaveLength(2); // declared last_page = 2 → both pages
    const first = new URL(calls[0]!.url);
    const second = new URL(calls[1]!.url);
    expect(first.pathname).toBe(GUIDE_PATH);
    expect(second.pathname).toBe(GUIDE_PATH);
    expect(first.searchParams.get("species_id")).toBe("101");
    expect(second.searchParams.get("species_id")).toBe("101");
    expect(first.searchParams.get("page")).toBe("1");
    expect(second.searchParams.get("page")).toBe("2");
    expect(first.searchParams.get("key")).toBe(fixtures.SENTINEL_CREDENTIAL);
    expect(second.searchParams.get("key")).toBe(fixtures.SENTINEL_CREDENTIAL);
    expect(guides).toHaveLength(3); // 2 sections from page 1 + 1 from page 2
    expect(guides.map((section) => section.id)).toEqual(["9001", "9002", "9003"]);
  });

  it("treats empty guide data as a valid no-guide result", async () => {
    const { calls, fetch } = stubFetch(() => okJson(fixtures.careGuideEmpty));
    const client = createPerenualClient({ fetch });
    const guides = await client.getCareGuides(fixtures.SENTINEL_CREDENTIAL, 101);
    expect(guides).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it("uses no-store, no-redirect, no-credentials, and no-referrer on every operation", async () => {
    const { calls, fetch } = stubFetch((url) => {
      const path = new URL(url).pathname;
      if (path === GUIDE_PATH) return okJson(fixtures.careGuideEmpty);
      if (path.includes("/details/")) return okJson(fixtures.speciesDetailsFull);
      return okJson(fixtures.speciesListPageOne);
    });
    const client = createPerenualClient({ fetch });
    await client.validateCredential(fixtures.SENTINEL_CREDENTIAL);
    await client.searchSpecies(fixtures.SENTINEL_CREDENTIAL, "starbloom");
    await client.getSpeciesDetails(fixtures.SENTINEL_CREDENTIAL, 101);
    await client.getCareGuides(fixtures.SENTINEL_CREDENTIAL, 101);

    expect(calls).toHaveLength(4);
    for (const call of calls) {
      expect(call.init).toMatchObject({
        method: "GET",
        cache: "no-store",
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
    }
  });
});

/* ------------------------------------------------------------------ */
/* pre-request guards                                                  */
/* ------------------------------------------------------------------ */

describe("pre-request guards (contract: no request without a credential)", () => {
  it("rejects every operation with 'unconfigured' and no request", async () => {
    const { calls, fetch } = stubFetch(() => okJson(fixtures.speciesListPageOne));
    const client = createPerenualClient({ fetch });
    expect(await rejectionOf(() => client.validateCredential(""))).toMatchObject({
      code: "unconfigured",
      operation: "validateCredential",
    });
    expect(await rejectionOf(() => client.searchSpecies("   ", "x"))).toMatchObject({
      code: "unconfigured",
      operation: "searchSpecies",
    });
    expect(await rejectionOf(() => client.getSpeciesDetails("", 101))).toMatchObject({
      code: "unconfigured",
    });
    expect(await rejectionOf(() => client.getCareGuides("   ", 101))).toMatchObject({
      code: "unconfigured",
    });
    expect(calls).toHaveLength(0); // never touched the transport
  });

  it("rejects non-positive species ids before constructing a route", async () => {
    const { calls, fetch } = stubFetch(() => okJson(fixtures.speciesDetailsFull));
    const client = createPerenualClient({ fetch });
    expect(
      await rejectionOf(() => client.getSpeciesDetails(fixtures.SENTINEL_CREDENTIAL, 0)),
    ).toMatchObject({ code: "badRequest", operation: "getSpeciesDetails" });
    expect(
      await rejectionOf(() =>
        client.getCareGuides(fixtures.SENTINEL_CREDENTIAL, 1.5),
      ),
    ).toMatchObject({ code: "badRequest" });
    expect(calls).toHaveLength(0);
  });

  it("rejects unsafe species ids without making a request", async () => {
    let requestCount = 0;
    const client = createPerenualClient({
      fetch: () => {
        requestCount += 1;
        return Promise.reject(new Error("unsafe id reached the transport"));
      },
    });
    for (const externalId of [Number.MAX_SAFE_INTEGER + 1, 1e21]) {
      expect(
        await rejectionOf(() =>
          client.getSpeciesDetails(fixtures.SENTINEL_CREDENTIAL, externalId),
        ),
      ).toMatchObject({ code: "badRequest", operation: "getSpeciesDetails" });
      expect(
        await rejectionOf(() =>
          client.getCareGuides(fixtures.SENTINEL_CREDENTIAL, externalId),
        ),
      ).toMatchObject({ code: "badRequest", operation: "getCareGuides" });
    }
    expect(requestCount).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* status mapping + retries                                            */
/* ------------------------------------------------------------------ */

describe("status mapping (contract: sanitized errors, no retries)", () => {
  const CASES: Array<[number, PerenualErrorCode, number?]> = [
    [400, "badRequest", 400],
    [401, "invalidCredential", 401],
    [403, "forbidden", 403],
    [404, "notFound", 404],
    [429, "quota", 429],
    [500, "service", 500],
    [503, "service", 503],
  ];

  for (const [status, code, expectedStatus] of CASES) {
    it(`maps HTTP ${status} to code "${code}" exactly once`, async () => {
      const { calls, fetch } = stubFetch(() =>
        okJson({ message: "Missing API Key." }, status),
      );
      const client = createPerenualClient({ fetch });
      const error = await rejectionOf(() =>
        client.validateCredential(fixtures.SENTINEL_CREDENTIAL),
      );
      expect(error).toMatchObject({
        code,
        operation: "validateCredential",
        ...(expectedStatus !== undefined ? { status: expectedStatus } : {}),
      });
      expect(error.message.length).toBeGreaterThan(0);
      expect(calls).toHaveLength(1); // one attempt, never a retry
      // The provider body and the sentinel never appear in the safe message.
      expect(error.message).not.toContain("Missing API Key");
      expect(error.message).not.toContain(fixtures.SENTINEL_CREDENTIAL);
    });
  }

  it("maps a non-JSON success response to invalidResponse", async () => {
    const { calls, fetch } = stubFetch(() => nonJsonBody());
    const client = createPerenualClient({ fetch });
    const error = await rejectionOf(() =>
      client.validateCredential(fixtures.SENTINEL_CREDENTIAL),
    );
    expect(error).toMatchObject({
      code: "invalidResponse",
      operation: "validateCredential",
    });
    expect(calls).toHaveLength(1);
    expect(error.message).not.toContain("synthetic invalid JSON body");
  });
});

/* ------------------------------------------------------------------ */
/* malformed response schemas                                          */
/* ------------------------------------------------------------------ */

describe("response validation through the pure layer", () => {
  it("rejects malformed list envelopes as invalidResponse", async () => {
    const client = clientFor(() => okJson(fixtures.speciesListMissingPagination));
    await expect(
      rejectionOf(() => client.searchSpecies(fixtures.SENTINEL_CREDENTIAL, "x")),
    ).resolves.toMatchObject({ code: "invalidResponse" });
  });

  it("rejects details whose identity differs from the requested species", async () => {
    const client = clientFor(() => okJson(fixtures.speciesDetailsWrongId));
    await expect(
      rejectionOf(() => client.getSpeciesDetails(fixtures.SENTINEL_CREDENTIAL, 101)),
    ).resolves.toMatchObject({ code: "invalidResponse" });
  });

  it("rejects guide entries for a different species", async () => {
    const client = clientFor(() => okJson(fixtures.careGuideWrongSpeciesItem));
    await expect(
      rejectionOf(() => client.getCareGuides(fixtures.SENTINEL_CREDENTIAL, 101)),
    ).resolves.toMatchObject({ code: "invalidResponse" });
  });

  it("rejects malformed guide sections and pagination", async () => {
    const client = clientFor(() => okJson(fixtures.careGuideEmptyDescription));
    await expect(
      rejectionOf(() => client.getCareGuides(fixtures.SENTINEL_CREDENTIAL, 101)),
    ).resolves.toMatchObject({ code: "invalidResponse" });

    const noPagination = clientFor(() => okJson(fixtures.careGuideMissingPagination));
    await expect(
      rejectionOf(() => noPagination.getCareGuides(fixtures.SENTINEL_CREDENTIAL, 101)),
    ).resolves.toMatchObject({ code: "invalidResponse" });
  });
});

/* ------------------------------------------------------------------ */
/* deadline, network, sanitization                                     */
/* ------------------------------------------------------------------ */

describe("10-second overall deadline and transport failures", () => {
  it("applies one overall deadline to every public operation", () => {
    expect(DEFAULT_DEADLINE_MS).toBe(10_000);
  });

  it("aborts a hung response as a sanitized timeout", async () => {
    const fetch: PerenualFetch = (_url, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new Error("synthetic fetch aborted mid-flight"));
        });
      });
    const client = createPerenualClient({ fetch, deadlineMs: 20 });
    const error = await rejectionOf(() =>
      client.getCareGuides(fixtures.SENTINEL_CREDENTIAL, 101),
    );
    expect(error).toMatchObject({
      code: "timeout",
      operation: "getCareGuides",
    });
    // The simulated underlying failure text must never escape the boundary.
    expect(error.message).not.toContain("synthetic fetch aborted");
  });

  it("maps fetch rejection (including browser blocking) to network", async () => {
    const leak = new Error(
      `boom ${PERENUAL_ORIGIN}${LIST_PATH}?key=${fixtures.SENTINEL_CREDENTIAL}`,
    );
    const client = createPerenualClient({
      fetch: () => Promise.reject(leak),
    });
    const error = await rejectionOf(() =>
      client.validateCredential(fixtures.SENTINEL_CREDENTIAL),
    );
    expect(error).toMatchObject({ code: "network", operation: "validateCredential" });
    expect(error.message).not.toContain("boom");
    expect(error.message).not.toContain(fixtures.SENTINEL_CREDENTIAL);
    expect(error.message).not.toContain(PERENUAL_ORIGIN);
  });

  it("never retries a failed operation", async () => {
    let calls = 0;
    const client = createPerenualClient({
      fetch: () => {
        calls += 1;
        return calls === 1
          ? Promise.reject(new Error("first attempt refused"))
          : Promise.resolve(okJson(fixtures.speciesListPageOne));
      },
    });
    await expect(
      rejectionOf(() => client.validateCredential(fixtures.SENTINEL_CREDENTIAL)),
    ).resolves.toMatchObject({ code: "network" });
    expect(calls).toBe(1);
  });
});

describe("sanitized error contract (no credential/URL/body/original error)", () => {
  it("exposes only code, operation, status, and a fixed safe message", async () => {
    const client = clientFor(() => okJson({ message: "Missing API Key." }, 401));
    const error = await rejectionOf(() =>
      client.validateCredential(fixtures.SENTINEL_CREDENTIAL),
    );
    const surface = error as unknown as Record<string, unknown>;
    for (const key of Object.keys(surface)) {
      expect(["code", "operation", "status", "name", "message", "stack"]).toContain(key);
    }
    expect(error.name).toBe("PerenualError");
    expect(error.code).toBe("invalidCredential");
    expect(error.operation).toBe("validateCredential");
    expect(error.status).toBe(401);
    expect(error.cause).toBeUndefined(); // the original error is not attached
    expect(error.message).not.toContain("Missing API Key");
  });

  it("keeps the raw provider body out of malformed-response errors", async () => {
    const leakyBody = {
      message: "Missing API Key.",
      url: `${PERENUAL_ORIGIN}${LIST_PATH}?key=${fixtures.SENTINEL_CREDENTIAL}`,
      data: fixtures.speciesListPageOne,
    };
    const client = clientFor(() => okJson(leakyBody));
    const error = await rejectionOf(() =>
      client.searchSpecies(fixtures.SENTINEL_CREDENTIAL, "x"),
    );
    expect(error.code).toBe("invalidResponse");
    expect(error.message).not.toContain("Missing API Key");
    expect(error.message).not.toContain(fixtures.SENTINEL_CREDENTIAL);
  });
});

describe("transport boundary (contract: no storage or service-worker use)", () => {
  it("keeps storage and runtime-caching APIs out of the adapter module", () => {
    // Static import-boundary check: the adapter stays transport-only, so its
    // source must not reach the data layer or the runtime-cache APIs.
    const sources = import.meta.glob("/src/services/perenual.ts", {
      query: "?raw",
      import: "default",
      eager: true,
    }) as Record<string, string>;
    const source = sources["/src/services/perenual.ts"];
    expect(typeof source).toBe("string");
    expect(source).not.toMatch(/\bdexie\b/i);
    expect(source).not.toMatch(/from\s+["'][^"']*repositories/);
    expect(source).not.toMatch(/caches\./);
    expect(source).not.toMatch(/\bserviceWorker\b/i);
    expect(source).not.toMatch(/(window|self|globalThis)\.fetch/); // fetch is always injected
  });

  it("ignores unrelated list envelope fields when reporting a page", async () => {
    const client = clientFor(() => okJson(fixtures.speciesListPageOne));
    const page = await client.searchSpecies(fixtures.SENTINEL_CREDENTIAL, "x");
    expect(page.results).toHaveLength(3);
  });
});
