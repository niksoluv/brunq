import { beforeEach, describe, expect, it } from "vitest";
import Dexie from "dexie";
import {
  careInfoRepository,
  db,
  ensureSeeded,
  plantsRepository,
  settingsRepository,
  speciesRepository,
  type CareInfoRow,
  type PlantRow,
} from "../../src/data/repositories";
import {
  bundledCareInfo,
  getCareInfo,
} from "../../src/services/enrichment";
import {
  createEnrichmentService,
  EnrichmentGateError,
  type EnrichmentDiagnosticEvent,
  type EnrichmentService,
} from "../../src/services/enrichment";
import {
  createPerenualClient,
  PERENUAL_ORIGIN,
  PerenualError,
  type PerenualFetch,
} from "../../src/services/perenual";
import * as fixtures from "../fixtures/perenual";
import { SENTINEL_CREDENTIAL } from "../fixtures/perenual";

async function monstera() {
  const species = await speciesRepository.get("monstera-deliciosa");
  if (species === undefined) throw new Error("seed catalog missing");
  return species;
}

/** Fresh per-test database state: close, delete the store, reseed. */
async function freshDb(): Promise<void> {
  db.close();
  await Dexie.delete("brunq-plant-care");
  await db.open();
  await ensureSeeded();
}

beforeEach(async () => {
  await freshDb();
});

/* ------------------------------------------------------------------ */
/* synthetic provider stub (003) — response JSON only, never real I/O  */
/* ------------------------------------------------------------------ */

const MONSTERA_BOTANICAL = "Monstera deliciosa";
const PLANT_NICKNAME = "Big monstera";
const PLANT_LOCATION = "living room";
/** A second distinct synthetic sentinel for replacement flows. */
const REPLACEMENT_CREDENTIAL = "sentinel-not-the-saved-credential";
const EXTERNAL_ID = 901;

interface RawItem {
  id: number;
  common_name: string;
  scientific_name: string[];
  other_name?: string[] | null;
}

function rawItem(id: number, common: string, scientific: string[]): RawItem {
  return { id, common_name: common, scientific_name: scientific, other_name: null };
}

function listPageOf(items: RawItem[]): unknown {
  return { current_page: 1, last_page: 1, total: items.length, data: items };
}

function detailsFor(externalId: number): Record<string, unknown> {
  return {
    id: externalId,
    common_name: "Window Monstera",
    scientific_name: [MONSTERA_BOTANICAL],
    description: "A synthetic window monstera description.",
    family: "Araceae",
    type: "Climbing evergreen",
    cycle: "Perennial",
    watering: "Average water needs",
    watering_general_benchmark: { unit: "days", value: [7] },
    sunlight: ["Bright indirect"],
    care_level: "Easy",
  };
}

function guidePageFor(externalId: number, page: number, lastPage: number): unknown {
  return {
    current_page: page,
    last_page: lastPage,
    total: lastPage,
    data: [
      {
        species_id: externalId,
        section: [
          {
            id: 7000 + page,
            type: "watering",
            description: `Synthetic watering guidance, page ${page}.`,
          },
        ],
      },
    ],
  };
}

interface ProviderStub {
  fetch: PerenualFetch;
  calls: string[];
}

/**
 * Stub transport: every call is answered from the route map, so no test ever
 * performs real network I/O. Unknown routes answer with a service error.
 */
function providerStub(
  respond: (url: URL, callIndex: number) => Response | undefined,
): ProviderStub {
  const calls: string[] = [];
  const fetch: PerenualFetch = (url) => {
    calls.push(url);
    const parsed = new URL(url);
    const answer = respond(parsed, calls.length);
    return Promise.resolve(answer ?? ok({}, 500));
  };
  return { fetch, calls };
}

function ok(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as unknown as Response;
}

function routeOf(url: URL): string {
  return url.pathname;
}

function searchRouteCalls(calls: string[]): URL[] {
  return calls
    .filter((call) => routeOf(new URL(call)).includes("species-list"))
    .map((call) => new URL(call));
}

function detailRouteCalls(calls: string[]): URL[] {
  return calls
    .filter((call) => routeOf(new URL(call)).includes("species/details"))
    .map((call) => new URL(call));
}

function guideRouteCalls(calls: string[]): URL[] {
  return calls
    .filter((call) => routeOf(new URL(call)).includes("care-guide-list"))
    .map((call) => new URL(call));
}

interface ServiceHarness {
  service: EnrichmentService;
  events: EnrichmentDiagnosticEvent[];
  calls: string[];
}

function harness(
  respond: (url: URL, callIndex: number) => Response | undefined,
): ServiceHarness {
  const events: EnrichmentDiagnosticEvent[] = [];
  const { fetch, calls } = providerStub(respond);
  const service = createEnrichmentService({
    client: createPerenualClient({ fetch }),
    online: () => true,
    diagnostics: (event) => events.push(event),
  });
  return { service, events, calls };
}

/** Connects... no longer needed inline below; tests seed settings directly. */

/** One exact-match provider: list → details id → two declared guide pages. */
function exactProvider(): ServiceHarness {
  let guideCalls = 0;
  return harness((url) => {
    if (routeOf(url).includes("species-list")) {
      return ok(listPageOf([rawItem(EXTERNAL_ID, "Window Monstera", [MONSTERA_BOTANICAL])]));
    }
    if (routeOf(url).includes("species/details")) {
      return ok(detailsFor(EXTERNAL_ID));
    }
    if (routeOf(url).includes("care-guide-list")) {
      guideCalls += 1;
      return ok(guidePageFor(EXTERNAL_ID, guideCalls, 2));
    }
    return undefined;
  });
}

const MONSTERA_ID = "monstera-deliciosa";

async function seedConnectedConfiguration(
  credential: string = SENTINEL_CREDENTIAL,
): Promise<void> {
  await settingsRepository.update({
    enrichmentApiKey: credential,
    enrichmentEnabled: true,
    enrichmentStatus: "connected",
    enrichmentStatusAt: "2026-12-10T08:00:00.000Z",
  });
}

/** Writes a botanically confirmed match record directly on the species row. */
async function seedConfirmedMatch(externalId: number = EXTERNAL_ID): Promise<void> {
  await db.species.update(MONSTERA_ID, {
    perenual: {
      state: "matched",
      selectedId: externalId,
      candidates: [],
      matchedBy: "botanical",
      checkedAt: "2026-12-10T08:30:00.000Z",
    },
  });
}

async function cachedPerenualRow(
  externalId: number = EXTERNAL_ID,
  fetchedAt = "2026-12-10T09:00:00.000Z",
): Promise<CareInfoRow> {  const row: CareInfoRow = {
    id: `${MONSTERA_ID}::perenual`,
    speciesId: MONSTERA_ID,
    sourceId: "perenual",
    sourceName: "Perenual",
    sourceUrl: "https://www.perenual.com/",
    fetchedAt,
    externalSpeciesId: externalId,
    payload: {
      tips: [],
      speciesDetails: {
        externalId,
        commonName: "Window Monstera",
        scientificNames: [MONSTERA_BOTANICAL],
        description: "Synthetic cached details.",
      },
      careGuides: [
        { id: "7100", type: "watering", description: "Synthetic cached guide." },
      ],
    },
  };
  await careInfoRepository.upsert(row);
  return row;
}

async function addTrackedPlant(): Promise<PlantRow> {
  const plant: PlantRow = {
    id: "enrich-plant",
    speciesId: MONSTERA_ID,
    displayName: PLANT_NICKNAME,
    location: PLANT_LOCATION,
    addedAt: "2026-12-01",
    activities: [
      { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-08" },
      {
        type: "fertilizing",
        intervalDays: 30,
        lastCompletedAt: "2026-11-20",
        nextDueAt: "2026-12-20",
      },
    ],
  };
  await plantsRepository.add(plant);
  return plant;
}

describe("bundledCareInfo adapter (FR-008, FR-009)", () => {
  it("derives water/light/temperature info from the species baseline", async () => {
    const info = await bundledCareInfo(await monstera());
    expect(info).not.toBeNull();
    expect(info!.sourceId).toBe("bundled");
    expect(info!.payload.watering).toBeTruthy();
    expect(info!.payload.light).toMatch(/bright/i);
    expect(info!.payload.temperature).toContain("18");
    expect(info!.payload.tips.length).toBeGreaterThan(0);
  });

  it("carries visible attribution fields", async () => {
    const info = await bundledCareInfo(await monstera());
    expect(info!.sourceName).toMatch(/catalog/i);
    expect(info!.sourceUrl).toBeTruthy();
    expect(info!.fetchedAt).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/,
    );
  });
});

describe("getCareInfo cache-first flow (FR-010)", () => {
  it("writes the first result into the cache under speciesId::sourceId", async () => {
    const species = await monstera();
    await getCareInfo(species);
    const rows = await careInfoRepository.bySpecies(species.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(`${species.id}::bundled`);
    expect(rows[0]!.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("returns the cached row on the next call without recomputation", async () => {
    const species = await monstera();
    const first = await getCareInfo(species);
    const rows = await careInfoRepository.bySpecies(species.id);
    rows[0]!.payload.tips.push("manually-added tip");
    await careInfoRepository.upsert(rows[0]!);

    const second = await getCareInfo(species);
    expect(second.id).toBe(first.id);
    expect(second.payload.tips).toContain("manually-added tip");
  });
});

/* ------------------------------------------------------------------ */
/* 003 US1 — connection lifecycle (contracts/enrichment-service.md)     */
/* ------------------------------------------------------------------ */

/** Allowed diagnostic fields (contract: never credentials/URLs/bodies). */
const ALLOWED_EVENT_KEYS = new Set([
  "operation",
  "outcome",
  "at",
  "localSpeciesId",
  "externalSpeciesId",
  "code",
  "httpStatus",
  "nextAction",
]);

function expectSafeEvents(events: EnrichmentDiagnosticEvent[]): void {
  for (const event of events) {
    for (const key of Object.keys(event)) {
      expect(ALLOWED_EVENT_KEYS.has(key)).toBe(true);
    }
    expect(event.at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    expect(typeof event.operation).toBe("string");
    expect(typeof event.outcome).toBe("string");
    expect(typeof event.nextAction).toBe("string");
  }
  const serialized = JSON.stringify(events);
  // No credential sentinel, no authenticated/public request URL, no raw body.
  expect(serialized).not.toContain(SENTINEL_CREDENTIAL);
  expect(serialized).not.toContain(REPLACEMENT_CREDENTIAL);
  expect(serialized).not.toContain("perenual.com/api");
  expect(serialized).not.toContain("Missing API Key");
}

describe("003 US1 connection lifecycle (connect / disable / remove)", () => {
  it("validates first, then stores the credential enabled and connected with one success event", async () => {
    const { service, events, calls } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok(fixtures.speciesListPageOne);
      }
      return undefined;
    });
    await service.connectPerenual(SENTINEL_CREDENTIAL);

    const settings = await settingsRepository.get();
    expect(settings.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    expect(settings.enrichmentEnabled).toBe(true);
    expect(settings.enrichmentStatus).toBe("connected");
    expect(settings.enrichmentStatusAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // The validate request is the only provider I/O.
    expect(calls).toHaveLength(1);
    expect(new URL(calls[0]!).searchParams.get("page")).toBe("1");

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "connect",
      outcome: "success",
      nextAction: "none",
    });
    expectSafeEvents(events);
  });

  it("rejects an empty credential without a request and emits exactly one failure event", async () => {
    const { service, events, calls } = harness(() => ok(fixtures.speciesListPageOne));
    await expect(service.connectPerenual("")).rejects.toMatchObject({
      code: "unconfigured",
    });
    expect(calls).toHaveLength(0); // no request without a credential (FR-004)
    const settings = await settingsRepository.get();
    expect(settings.enrichmentApiKey).toBeUndefined();
    expect(settings.enrichmentEnabled).toBe(false);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "connect",
      outcome: "failure",
      code: "unconfigured",
      nextAction: "checkCredential",
    });
    expectSafeEvents(events);
  });

  it("a failed first validation stores no credential and reports a safe error", async () => {
    const { service, events } = harness(() =>
      ok({ message: "Missing API Key." }, 401),
    );
    let caught: unknown = null;
    try {
      await service.connectPerenual(SENTINEL_CREDENTIAL);
    } catch (error: unknown) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(PerenualError);
    expect(caught).toMatchObject({
      code: "invalidCredential",
      status: 401,
      operation: "validateCredential",
    });

    const settings = await settingsRepository.get();
    expect(settings.enrichmentApiKey).toBeUndefined();
    expect(settings.enrichmentEnabled).toBe(false);
    // Visible specific failure comes from the sanitized safe message (FR-012).
    expect((caught as Error).message).toContain("Perenual rejected this credential");

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "connect",
      outcome: "failure",
      code: "invalidCredential",
      httpStatus: 401,
      nextAction: "checkCredential",
    });
    expectSafeEvents(events);
  });

  it("a failed replacement validation leaves the previous configuration untouched", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service, events, calls } = harness(() =>
      ok({ message: "Missing API Key." }, 403),
    );
    await expect(
      service.connectPerenual(REPLACEMENT_CREDENTIAL),
    ).rejects.toMatchObject({ code: "forbidden" });

    const settings = await settingsRepository.get();
    expect(settings.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    expect(settings.enrichmentEnabled).toBe(true);
    expect(settings.enrichmentStatus).toBe("connected");
    expect(settings.enrichmentStatusAt).toBe("2026-12-10T08:00:00.000Z");

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "connect",
      outcome: "failure",
      code: "forbidden",
      httpStatus: 403,
    });
    expectSafeEvents(events);
    expect(calls).toHaveLength(1); // exactly one validated-attempt request
  });

  it("disable turns enrichment off, keeps the credential and every cache row, one event", async () => {
    await seedConnectedConfiguration();
    const cached = await cachedPerenualRow();
    const { service, events, calls } = harness(() => undefined);
    await service.disablePerenual();

    const settings = await settingsRepository.get();
    expect(settings.enrichmentEnabled).toBe(false);
    expect(settings.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    expect(settings.enrichmentStatus).toBe("connected");

    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toEqual(cached);
    expect(calls).toHaveLength(0); // disable performs no provider I/O
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "disable",
      outcome: "success",
      nextAction: "none",
    });
    expectSafeEvents(events);
  });

  it("removing the credential clears key, enabled and status, keeps caches, one event", async () => {
    await seedConnectedConfiguration();
    await cachedPerenualRow();
    const { service, events } = harness(() => {
      throw new Error("removal must perform no provider I/O");
    });
    await service.removePerenualCredential();

    const settings = await settingsRepository.get();
    expect(settings.enrichmentApiKey).toBeUndefined();
    expect(settings.enrichmentEnabled).toBe(false);
    expect(settings.enrichmentStatus).toBeUndefined();
    expect(settings.enrichmentStatusAt).toBeUndefined();
    // Cached provider content survives removal (FR-019).
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toBeDefined();

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "removeCredential",
      outcome: "success",
      nextAction: "none",
    });
    expectSafeEvents(events);
  });
});

/* ------------------------------------------------------------------ */
/* 003 US1 — persisted botanical match resolution                       */
/* ------------------------------------------------------------------ */

describe("003 US1 match resolution (exact, ambiguous, no-match, retry, selection)", () => {
  it("auto-matches exactly one distinct exact botanical candidate and persists it", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = exactProvider();
    const match = await service.resolvePerenualMatch(MONSTERA_ID);

    expect(match).toMatchObject({
      state: "matched",
      selectedId: EXTERNAL_ID,
      matchedBy: "botanical",
      candidates: [],
    });
    expect(match.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const stored = (await speciesRepository.get(MONSTERA_ID))?.perenual;
    expect(stored).toEqual(match);

    // One search request; the query is the botanical name only.
    expect(searchRouteCalls(calls)).toHaveLength(1);
    const query = new URL(calls[0]!).searchParams;
    expect(query.get("q")).toBe(MONSTERA_BOTANICAL);

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "match",
      outcome: "success",
      localSpeciesId: MONSTERA_ID,
      externalSpeciesId: EXTERNAL_ID,
      nextAction: "none",
    });
    expectSafeEvents(events);
  });

  it("serves the persisted match on repeated views without a new lookup or event", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = exactProvider();
    const first = await service.resolvePerenualMatch(MONSTERA_ID);
    const second = await service.resolvePerenualMatch(MONSTERA_ID);
    expect(second).toEqual(first);
    expect(searchRouteCalls(calls)).toHaveLength(1);
    expect(events).toHaveLength(1); // resolution ran once
  });

  it("persists multiple exact candidates as needsSelection and requests no content before selection", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 2,
          data: [
            rawItem(901, "Window Monstera", [MONSTERA_BOTANICAL]),
            rawItem(902, "Fruit Monstera", ["Monstera deliciosissima", MONSTERA_BOTANICAL]),
          ],
        });
      }
      return ok(detailsFor(901)); // must never be reached
    });

    const match = await service.resolvePerenualMatch(MONSTERA_ID);
    expect(match.state).toBe("needsSelection");
    expect(match.candidates.map((candidate) => candidate.id)).toEqual([901, 902]);
    expect(match.matchedBy).toBeUndefined();
    const stored = (await speciesRepository.get(MONSTERA_ID))?.perenual;
    expect(stored?.state).toBe("needsSelection");

    // Candidate state must not auto-retrieve species content.
    expect(await service.ensurePerenualSnapshot(MONSTERA_ID)).toBeNull();
    expect(detailRouteCalls(calls)).toHaveLength(0);
    expect(guideRouteCalls(calls)).toHaveLength(0);

    expect(events.map((event) => event.operation)).toEqual(["match"]);
    expect(events[0]).toMatchObject({
      operation: "match",
      outcome: "needsSelection",
      nextAction: "selectMatch",
    });
    expectSafeEvents(events);
  });

  it("a single non-exact candidate still requires explicit user selection", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        // Same botanical family, but the scientific name is NOT our species.
        return ok(listPageOf([rawItem(903, "Twin Monstera", ["Monstera adansonii"])]));
      }
      return ok(detailsFor(903));
    });
    const match = await service.resolvePerenualMatch(MONSTERA_ID);
    expect(match.state).toBe("needsSelection");
    expect(match.candidates).toHaveLength(1);
    expect(detailRouteCalls(calls)).toHaveLength(0);
    expect(events[0]).toMatchObject({
      operation: "match",
      outcome: "needsSelection",
      nextAction: "selectMatch",
    });
  });

  it("persists a no-match result; repeated views do not repeat the lookup", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok(fixtures.speciesListEmpty);
      }
      return ok(detailsFor(901));
    });
    const match = await service.resolvePerenualMatch(MONSTERA_ID);
    expect(match.state).toBe("none");
    expect((await speciesRepository.get(MONSTERA_ID))?.perenual?.state).toBe(
      "none",
    );

    const again = await service.resolvePerenualMatch(MONSTERA_ID);
    expect(again.state).toBe("none");
    expect(searchRouteCalls(calls)).toHaveLength(1); // no repeated lookup
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      operation: "match",
      outcome: "none",
      localSpeciesId: MONSTERA_ID,
    });
    expectSafeEvents(events);
  });

  it("explicit match retry reopens a resolved no-match and can resolve it", async () => {
    await seedConnectedConfiguration();
    let exact: boolean = false;
    const { service, events, calls } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok(
          exact
            ? listPageOf([rawItem(EXTERNAL_ID, "Window Monstera", [MONSTERA_BOTANICAL])])
            : fixtures.speciesListEmpty,
        );
      }
      return ok(detailsFor(EXTERNAL_ID));
    });
    await service.resolvePerenualMatch(MONSTERA_ID);
    expect((await speciesRepository.get(MONSTERA_ID))?.perenual?.state).toBe(
      "none",
    );

    exact = true;
    const retried = await service.resolvePerenualMatch(MONSTERA_ID, {
      retry: true,
    });
    expect(retried.state).toBe("matched");
    expect(retried.selectedId).toBe(EXTERNAL_ID);
    expect(
      (await speciesRepository.get(MONSTERA_ID))?.perenual?.matchedBy,
    ).toBe("botanical");
    expect(searchRouteCalls(calls)).toHaveLength(2); // the retry ran again
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({
      operation: "match",
      outcome: "success",
      externalSpeciesId: EXTERNAL_ID,
    });
  });

  it("user selection accepts only a persisted candidate and stores matchedBy user", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 2,
          data: [
            rawItem(901, "Window Monstera", [MONSTERA_BOTANICAL]),
            rawItem(902, "Fruit Monstera", [MONSTERA_BOTANICAL]),
          ],
        });
      }
      return ok(detailsFor(902));
    });
    await service.resolvePerenualMatch(MONSTERA_ID);
    await service.selectPerenualMatch(MONSTERA_ID, 902);

    const stored = (await speciesRepository.get(MONSTERA_ID))?.perenual;
    expect(stored).toMatchObject({
      state: "matched",
      selectedId: 902,
      matchedBy: "user",
      candidates: [],
    });

    // Selection persists with no provider content request of its own.
    expect(detailRouteCalls(calls)).toHaveLength(0);
    expect(guideRouteCalls(calls)).toHaveLength(0);

    // Only a listed candidate may be chosen — the match record keeps its state.
    await expect(service.selectPerenualMatch(MONSTERA_ID, 999)).rejects.toThrow(
      /candidate/i,
    );
    await expect(
      service.selectPerenualMatch(MONSTERA_ID, 901),
    ).rejects.toThrow();
    expect((await speciesRepository.get(MONSTERA_ID))?.perenual).toEqual(stored);

    expect(events.filter((event) => event.operation === "selectMatch")).toHaveLength(1);
    expect(events.find((event) => event.operation === "selectMatch")).toMatchObject({
      outcome: "success",
      localSpeciesId: MONSTERA_ID,
      externalSpeciesId: 902,
      nextAction: "none",
    });
    expectSafeEvents(events);
  });
});

/* ------------------------------------------------------------------ */
/* 003 US1 — snapshot retrieval (match-gated, cache-first, one write)   */
/* ------------------------------------------------------------------ */

describe("003 US1 source-specific snapshot retrieval", () => {
  it("retrieves, validates, and stores one attributed Perenual snapshot", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = exactProvider();
    await service.resolvePerenualMatch(MONSTERA_ID);
    const row = await service.ensurePerenualSnapshot(MONSTERA_ID);

    expect(row).not.toBeNull();
    expect(row!.id).toBe(`${MONSTERA_ID}::perenual`);
    expect(row!.speciesId).toBe(MONSTERA_ID);
    expect(row!.sourceId).toBe("perenual");
    expect(row!.sourceName).toBe("Perenual");
    expect(row!.sourceUrl).toBe("https://www.perenual.com/");
    expect(row!.externalSpeciesId).toBe(EXTERNAL_ID);
    expect(row!.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(row!.payload.speciesDetails).toMatchObject({
      externalId: EXTERNAL_ID,
      commonName: "Window Monstera",
      wateringIntervalDays: 7,
    });
    expect(row!.payload.careGuides).toHaveLength(2);

    // The stored row is the returned row (details + all guide pages = one put).
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toEqual(row);

    expect(searchRouteCalls(calls)).toHaveLength(1);
    expect(detailRouteCalls(calls)).toHaveLength(1);
    expect(guideRouteCalls(calls)).toHaveLength(2); // declared last_page 2

    expect(events).toHaveLength(2); // match + ensureSnapshot; one each
    expect(events[1]).toMatchObject({
      operation: "ensureSnapshot",
      outcome: "success",
      localSpeciesId: MONSTERA_ID,
      externalSpeciesId: EXTERNAL_ID,
      nextAction: "none",
    });
    expectSafeEvents(events);
  });

  it("a cache hit needs no provider request and emits no new event", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = exactProvider();
    await service.resolvePerenualMatch(MONSTERA_ID);
    const first = await service.ensurePerenualSnapshot(MONSTERA_ID);
    const countAfterFirst = calls.length;
    const eventsAfterFirst = events.length;

    const second = await service.ensurePerenualSnapshot(MONSTERA_ID);
    expect(second).toEqual(first);
    expect(calls.length).toBe(countAfterFirst);
    expect(events.length).toBe(eventsAfterFirst); // cache-only reads emit nothing

    // SC-005 shape (quickstart §2.4): 20 consecutive openings of an
    // unchanged enriched plant cause no further retrieval.
    for (let opening = 0; opening < 20; opening += 1) {
      await service.ensurePerenualSnapshot(MONSTERA_ID);
    }
    expect(calls.length).toBe(countAfterFirst);
    expect(events.length).toBe(eventsAfterFirst);
  });

  it("concurrent ensures share one single-flight retrieval and one event", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = exactProvider();
    await service.resolvePerenualMatch(MONSTERA_ID);
    const [a, b] = await Promise.all([
      service.ensurePerenualSnapshot(MONSTERA_ID),
      service.ensurePerenualSnapshot(MONSTERA_ID),
    ]);
    expect(b).toEqual(a);
    expect(detailRouteCalls(calls)).toHaveLength(1); // StrictMode/repeated callers share
    expect(guideRouteCalls(calls)).toHaveLength(2);
    expect(events.filter((event) => event.operation === "ensureSnapshot")).toHaveLength(1);
  });

  it("empty guide data is a valid snapshot with an empty careGuides array", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok(listPageOf([rawItem(EXTERNAL_ID, "Window Monstera", [MONSTERA_BOTANICAL])]));
      }
      if (routeOf(url).includes("species/details")) {
        return ok(detailsFor(EXTERNAL_ID));
      }
      if (routeOf(url).includes("care-guide-list")) {
        return ok(fixtures.careGuideEmpty);
      }
      return undefined;
    });
    await service.resolvePerenualMatch(MONSTERA_ID);
    const row = await service.ensurePerenualSnapshot(MONSTERA_ID);
    expect(row!.payload.careGuides).toEqual([]);
    expect(row!.payload.speciesDetails).toMatchObject({ externalId: EXTERNAL_ID });
    expect(detailRouteCalls(calls)).toHaveLength(1);
    expect(events[1]).toMatchObject({
      operation: "ensureSnapshot",
      outcome: "success",
    });
  });

  it("a retrieval failure writes no snapshot and emits exactly one failure event", async () => {
    await seedConnectedConfiguration();
    const { service, events, calls } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok(listPageOf([rawItem(EXTERNAL_ID, "Window Monstera", [MONSTERA_BOTANICAL])]));
      }
      if (routeOf(url).includes("species/details")) {
        return ok({ message: "boom" }, 500);
      }
      return ok(guidePageFor(EXTERNAL_ID, 1, 1));
    });
    await service.resolvePerenualMatch(MONSTERA_ID);
    await expect(service.ensurePerenualSnapshot(MONSTERA_ID)).rejects.toMatchObject({
      code: "service",
      status: 500,
    });
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toBeUndefined(); // no write on failure
    const ensureEvents = events.filter(
      (event) => event.operation === "ensureSnapshot",
    );
    expect(ensureEvents).toHaveLength(1);
    expect(ensureEvents[0]).toMatchObject({
      outcome: "failure",
      code: "service",
      httpStatus: 500,
      nextAction: "retryLater",
      localSpeciesId: MONSTERA_ID,
      externalSpeciesId: EXTERNAL_ID,
    });
    expectSafeEvents(events);
    expect(calls).toHaveLength(2); // search + failed details; guides never requested
  });

  it("cache reads stay ungated: a cached row is served while enrichment is offline", async () => {
    await seedConnectedConfiguration();
    await seedConfirmedMatch(EXTERNAL_ID);
    const cached = await cachedPerenualRow();
    const { fetch, calls } = providerStub(() => ok(fixtures.careGuideEmpty));
    const events: EnrichmentDiagnosticEvent[] = [];
    const offlineService = createEnrichmentService({
      client: createPerenualClient({ fetch }),
      online: () => false,
      diagnostics: (event) => events.push(event),
    });
    const row = await offlineService.ensurePerenualSnapshot(MONSTERA_ID);
    expect(row).toEqual(cached);
    expect(calls).toHaveLength(0); // served from cache, offline
    expect(events).toHaveLength(0);
  });

  it("no snapshot is fetched while enrichment is disabled without a cache", async () => {
    const { service, events, calls } = exactProvider();
    await expect(service.ensurePerenualSnapshot(MONSTERA_ID)).rejects.toBeInstanceOf(
      EnrichmentGateError,
    );
    expect(calls).toHaveLength(0);
    expect(events).toHaveLength(0); // gated reads emit no event
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toBeUndefined();
  });

  it("no content is fetched offline without a cache, and the match stays unresolved", async () => {
    await seedConnectedConfiguration();
    const { fetch, calls } = providerStub(() => ok(fixtures.speciesListPageOne));
    const events: EnrichmentDiagnosticEvent[] = [];
    const offlineService = createEnrichmentService({
      client: createPerenualClient({ fetch }),
      online: () => false,
      diagnostics: (event) => events.push(event),
    });
    await expect(
      offlineService.ensurePerenualSnapshot(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "offline" });
    expect(calls).toHaveLength(0);
    expect(events).toHaveLength(0);
    expect((await speciesRepository.get(MONSTERA_ID))?.perenual).toBeUndefined();
  });
});

/* ------------------------------------------------------------------ */
/* 003 US1 — schedule immutability + transactional cache invalidation   */
/* ------------------------------------------------------------------ */

describe("003 US1 schedule immutability and match-change invalidation", () => {
  it("deeply preserves every existing plant activity through the full US1 flow", async () => {
    const plant = await addTrackedPlant();
    const before = JSON.stringify(plant.activities);
    const { service, calls } = exactProvider();
    await seedConnectedConfiguration();

    await service.resolvePerenualMatch(MONSTERA_ID);
    await service.ensurePerenualSnapshot(MONSTERA_ID);

    const after = (await plantsRepository.get(plant.id))?.activities;
    expect(JSON.stringify(after)).toBe(before);
    expect(await plantsRepository.list()).toHaveLength(1);

    // No personal plant data ever leaves the device (FR-005).
    for (const call of calls) {
      expect(call).not.toContain(PLANT_NICKNAME);
      expect(call).not.toContain(PLANT_LOCATION);
    }
  });

  it("a changed match deletes only the local species' Perenual snapshot", async () => {
    await seedConnectedConfiguration();
    // Start ambiguous, confirm the first candidate, cache its snapshot...
    const { service } = harness((url, callIndex) => {
      if (routeOf(url).includes("species-list")) {
        void callIndex;
        return ok({
          current_page: 1,
          last_page: 1,
          total: 2,
          data: [
            rawItem(901, "Window Monstera", [MONSTERA_BOTANICAL]),
            rawItem(902, "Fruit Monstera", [MONSTERA_BOTANICAL]),
          ],
        });
      }
      if (routeOf(url).includes("species/details")) {
        return ok(detailsFor(901));
      }
      return ok(guidePageFor(901, 1, 1));
    });
    await service.resolvePerenualMatch(MONSTERA_ID);
    await service.selectPerenualMatch(MONSTERA_ID, 901);
    await service.ensurePerenualSnapshot(MONSTERA_ID);
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).not.toBeUndefined();
    // ...and keep a bundled row side by side.
    await careInfoRepository.upsert({
      id: `${MONSTERA_ID}::bundled`,
      speciesId: MONSTERA_ID,
      sourceId: "bundled",
      sourceName: "brunq bundled catalog",
      sourceUrl: "app://bundled-catalog",
      fetchedAt: "2026-12-08T10:00:00.000Z",
      payload: { tips: ["Bundled tip survives."] },
    });

    // Retry resolves to different candidates: the old Perenual cache must go.
    await service.resolvePerenualMatch(MONSTERA_ID, { retry: true });
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toBeUndefined();
    const bundled = await careInfoRepository.bySpeciesAndSource(
      MONSTERA_ID,
      "bundled",
    );
    expect(bundled!.payload.tips).toEqual(["Bundled tip survives."]);
    // Plants are never touched by a match change.
    expect(await plantsRepository.list()).toHaveLength(0);
  });
});

/* ------------------------------------------------------------------ */
/* 003 US2 (T025) — ungated cache reads + persistent blocks + failures  */
/* ------------------------------------------------------------------ */

describe("003 US2 cache reads stay ungated (disabled, keyless, offline, blocked)", () => {
  it("a keyless configuration still serves cached content with no request or event", async () => {
    await seedConfirmedMatch(EXTERNAL_ID);
    const cached = await cachedPerenualRow();
    await settingsRepository.update({ enrichmentEnabled: true });
    const { fetch, calls } = providerStub(() => ok(fixtures.careGuideEmpty));
    const events: EnrichmentDiagnosticEvent[] = [];
    const keylessService = createEnrichmentService({
      client: createPerenualClient({ fetch }),
      online: () => true,
      diagnostics: (event) => events.push(event),
    });
    const row = await keylessService.ensurePerenualSnapshot(MONSTERA_ID);
    expect(row).toEqual(cached);
    expect(calls).toHaveLength(0);
    expect(events).toHaveLength(0);
  });

  it("a persisted quota block stops automatic requests but never hides the cache", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    const cached = await cachedPerenualRow();
    await settingsRepository.update({
      enrichmentStatus: "quota",
      enrichmentStatusAt: "2026-12-11T08:00:00.000Z",
    });
    const { fetch, calls } = providerStub(() => ok(fixtures.careGuideEmpty));
    const events: EnrichmentDiagnosticEvent[] = [];
    const service = createEnrichmentService({
      client: createPerenualClient({ fetch }),
      online: () => true,
      diagnostics: (event) => events.push(event),
    });
    // With a cache: ungated read, zero I/O, zero events.
    expect(await service.ensurePerenualSnapshot(MONSTERA_ID)).toEqual(cached);
    expect(calls).toHaveLength(0);
    expect(events).toHaveLength(0);
    // Without a cache: the block rejects the view with no event and no write.
    await db.careInfo.clear();
    await expect(
      service.ensurePerenualSnapshot(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "blocked" });
    expect(calls).toHaveLength(0);
    expect(events).toHaveLength(0);
  });
});

describe("003 US2 persistent invalid/forbidden/quota blocks (T025/T027)", () => {
  const BLOCK_CASES: Array<{
    status: 401 | 403 | 429;
    adapterCode: "invalidCredential" | "forbidden" | "quota";
    persisted: "invalid" | "forbidden" | "quota";
    nextAction: "checkCredential" | "retryLater";
  }> = [
    { status: 401, adapterCode: "invalidCredential", persisted: "invalid", nextAction: "checkCredential" },
    { status: 403, adapterCode: "forbidden", persisted: "forbidden", nextAction: "checkCredential" },
    { status: 429, adapterCode: "quota", persisted: "quota", nextAction: "retryLater" },
  ];

  for (const testCase of BLOCK_CASES) {
    it(`a ${String(testCase.status)} retrieval failure persists the "${testCase.persisted}" block with a timestamp`, async () => {
      await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
      await seedConfirmedMatch(EXTERNAL_ID);
      const { service, events } = harness(() =>
        ok({ message: "Missing API Key." }, testCase.status),
      );
      await expect(
        service.ensurePerenualSnapshot(MONSTERA_ID),
      ).rejects.toMatchObject({ code: testCase.adapterCode });

      const settings = await settingsRepository.get();
      expect(settings.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
      expect(settings.enrichmentEnabled).toBe(true);
      expect(settings.enrichmentStatus).toBe(testCase.persisted);
      expect(settings.enrichmentStatusAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

      const failureEvents = events.filter(
        (event) => event.operation === "ensureSnapshot",
      );
      expect(failureEvents).toHaveLength(1);
      expect(failureEvents[0]).toMatchObject({
        outcome: "failure",
        code: testCase.adapterCode,
        httpStatus: testCase.status,
        nextAction: testCase.nextAction,
        localSpeciesId: MONSTERA_ID,
        externalSpeciesId: EXTERNAL_ID,
      });
      expectSafeEvents(events);
    });
  }

  it("an automatic view makes no provider request and emits no event while blocked", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    await settingsRepository.update({
      enrichmentStatus: "forbidden",
      enrichmentStatusAt: "2026-12-11T08:00:00.000Z",
    });
    const { service, events, calls } = exactProvider();
    await expect(
      service.ensurePerenualSnapshot(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "blocked" });
    await expect(
      service.resolvePerenualMatch(MONSTERA_ID, { retry: true }),
    ).rejects.toMatchObject({ code: "blocked" });
    expect(calls).toHaveLength(0); // suppressed before any I/O
    expect(events).toHaveLength(0); // gate rejections emit no event spam
    // Cached content remains readable while blocked (ungated reads).
    const cached = await cachedPerenualRow();
    expect(await service.ensurePerenualSnapshot(MONSTERA_ID)).toEqual(cached);
    expect(calls).toHaveLength(0);
  });

  it("a match search failure persists the block too and keeps no half-written match", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service, events } = harness(() =>
      ok({ message: "Missing API Key." }, 429),
    );
    await expect(
      service.resolvePerenualMatch(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "quota" });
    const settings = await settingsRepository.get();
    expect(settings.enrichmentStatus).toBe("quota");
    // No match record was persisted on failure.
    expect((await speciesRepository.get(MONSTERA_ID))?.perenual).toBeUndefined();
    const matchEvents = events.filter((event) => event.operation === "match");
    expect(matchEvents).toHaveLength(1);
    expect(matchEvents[0]).toMatchObject({
      operation: "match",
      outcome: "failure",
      code: "quota",
      httpStatus: 429,
      nextAction: "retryLater",
    });
    expectSafeEvents(events);
  });

  it("connect with a valid credential clears an existing block (reconnect)", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await settingsRepository.update({
      enrichmentStatus: "invalid",
      enrichmentStatusAt: "2026-12-11T08:00:00.000Z",
    });
    const { service, calls } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok(fixtures.speciesListPageOne);
      }
      return ok(detailsFor(EXTERNAL_ID));
    });
    // The empty-input reconnect re-validates the SAVED credential.
    await service.connectPerenual(SENTINEL_CREDENTIAL);
    const settings = await settingsRepository.get();
    expect(settings.enrichmentStatus).toBe("connected");
    // The block is gone: automatic attempts are allowed again.
    await service.resolvePerenualMatch(MONSTERA_ID);
    expect(searchRouteCalls(calls)).toHaveLength(2); // validate + match search
  });

  it("disabled outranks the persisted block and blocks without touching the status", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    await settingsRepository.update({
      enrichmentEnabled: false,
      enrichmentStatus: "quota",
      enrichmentStatusAt: "2026-12-11T08:00:00.000Z",
    });
    const { service } = exactProvider();
    await expect(
      service.ensurePerenualSnapshot(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "disabled" });
    const settings = await settingsRepository.get();
    expect(settings.enrichmentStatus).toBe("quota"); // untouched by the gate
  });
});

describe("003 US2 failure modes keep bundled advice and last-good cache (T025)", () => {
  function hungService(): ServiceHarness {
    const events: EnrichmentDiagnosticEvent[] = [];
    const client = createPerenualClient({
      fetch: (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new Error("synthetic fetch aborted mid-flight"));
          });
        }),
      deadlineMs: 20,
    });
    const service = createEnrichmentService({
      client,
      online: () => true,
      diagnostics: (event) => events.push(event),
    });
    return { service, events, calls: [] };
  }

  it("an overall-deadline timeout is sanitized, non-blocking, and preserves the last good snapshot", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    const lastGood = await cachedPerenualRow();
    const { service, events } = hungService();
    // The explicit refresh bypasses the cache, so the deadline really fires.
    await expect(
      service.refreshPerenualSnapshot(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "timeout" });
    // The last good snapshot is untouched with its original attribution.
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toEqual(lastGood);
    expect((await settingsRepository.get()).enrichmentStatus).toBe("connected");
    const failureEvents = events.filter(
      (event) => event.operation === "refreshSnapshot",
    );
    expect(failureEvents).toHaveLength(1);
    expect(failureEvents[0]).toMatchObject({
      outcome: "failure",
      code: "timeout",
      nextAction: "retryLater",
      localSpeciesId: MONSTERA_ID,
      externalSpeciesId: EXTERNAL_ID,
    });
    expectSafeEvents(events);
  });

  it("a network failure maps to checkConnection and never blocks", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    // No cached snapshot: the ensure must actually attempt the retrieval.
    const events: EnrichmentDiagnosticEvent[] = [];
    const service = createEnrichmentService({
      client: createPerenualClient({
        fetch: () =>
          Promise.reject(
            new Error("boom " + PERENUAL_ORIGIN + "?key=" + SENTINEL_CREDENTIAL),
          ),
      }),
      online: () => true,
      diagnostics: (event) => events.push(event),
    });
    await expect(
      service.ensurePerenualSnapshot(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "network" });
    expect((await settingsRepository.get()).enrichmentStatus).toBe("connected");
    const failureEvents = events.filter(
      (event) => event.operation === "ensureSnapshot",
    );
    expect(failureEvents).toHaveLength(1);
    expect(failureEvents[0]).toMatchObject({
      outcome: "failure",
      code: "network",
      nextAction: "checkConnection",
    });
    expectSafeEvents(events);
  });

  it("service failures (500/503) map to retryLater and never block or rewrite the cache", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    const lastGood = await cachedPerenualRow();
    for (const status of [500, 503]) {
      const { service, events } = harness((url) =>
        routeOf(url).includes("species/details")
          ? ok({ message: "boom" }, status)
          : ok(guidePageFor(EXTERNAL_ID, 1, 1)),
      );
      await expect(
        service.refreshPerenualSnapshot(MONSTERA_ID),
      ).rejects.toMatchObject({ code: "service", status });
      expect(
        await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
      ).toEqual(lastGood); // last good cache preserved
      expect((await settingsRepository.get()).enrichmentStatus).toBe("connected");
      const failureEvents = events.filter(
        (event) => event.operation === "refreshSnapshot",
      );
      expect(failureEvents).toHaveLength(1);
      expect(failureEvents[0]).toMatchObject({
        outcome: "failure",
        code: "service",
        httpStatus: status,
        nextAction: "retryLater",
      });
      expectSafeEvents(events);
    }
  });

  it("a malformed/invalid response keeps the last good snapshot and never blocks", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    const lastGood = await cachedPerenualRow();
    const { service, events } = harness((url) => {
      if (routeOf(url).includes("species/details")) {
        return ok(fixtures.speciesDetailsWrongId); // wrong identity → invalidResponse
      }
      return ok(guidePageFor(EXTERNAL_ID, 1, 1));
    });
    // Bypass the cache: an explicit refresh really performs the retrieval.
    await expect(
      service.refreshPerenualSnapshot(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "invalidResponse" });
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toEqual(lastGood);
    expect((await settingsRepository.get()).enrichmentStatus).toBe("connected");
    const failureEvents = events.filter(
      (event) => event.operation === "refreshSnapshot",
    );
    expect(failureEvents).toHaveLength(1);
    expect(failureEvents[0]).toMatchObject({
      outcome: "failure",
      code: "invalidResponse",
    });
    expectSafeEvents(events);
  });

  it("an explicit match retry failing leaves the previous match and snapshot intact", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    const snapshotBefore = await careInfoRepository.bySpeciesAndSource(
      MONSTERA_ID,
      "perenual",
    );
    const { service, events } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok(fixtures.speciesListMissingPagination);
      }
      return ok(guidePageFor(EXTERNAL_ID, 1, 1));
    });
    await expect(
      service.resolvePerenualMatch(MONSTERA_ID, { retry: true }),
    ).rejects.toMatchObject({ code: "invalidResponse" });
    expect((await speciesRepository.get(MONSTERA_ID))?.perenual).toMatchObject({
      state: "matched",
      selectedId: EXTERNAL_ID,
      matchedBy: "botanical",
    });
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toEqual(snapshotBefore);
    expect((await settingsRepository.get()).enrichmentStatus).toBe("connected");
    expect(events.filter((event) => event.operation === "match")).toHaveLength(1);
    expectSafeEvents(events);
  });
});

describe("003 US2 explicit content-only refresh (T025/T028)", () => {
  it("replaces the cached snapshot with validated new content and a new retrieval time", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    await cachedPerenualRow(EXTERNAL_ID, "2026-12-10T09:00:00.000Z");
    const { service, events, calls } = exactProvider();
    const refreshed = await service.refreshPerenualSnapshot(MONSTERA_ID);

    expect(refreshed.fetchedAt).not.toBe("2026-12-10T09:00:00.000Z");
    expect(refreshed.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(refreshed.externalSpeciesId).toBe(EXTERNAL_ID);
    expect(refreshed.payload.careGuides).toHaveLength(2);
    // Exactly one atomic replacement lives in the cache afterwards.
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toEqual(refreshed);
    expect(detailRouteCalls(calls)).toHaveLength(1);
    expect(guideRouteCalls(calls)).toHaveLength(2);
    const refreshEvents = events.filter(
      (event) => event.operation === "refreshSnapshot",
    );
    expect(refreshEvents).toHaveLength(1);
    expect(refreshEvents[0]).toMatchObject({
      outcome: "success",
      localSpeciesId: MONSTERA_ID,
      externalSpeciesId: EXTERNAL_ID,
      nextAction: "none",
    });
    expectSafeEvents(events);
  });

  it("a successful refresh never writes a connection status when none existed", async () => {
    await seedConfirmedMatch(EXTERNAL_ID);
    await cachedPerenualRow(EXTERNAL_ID, "2026-12-10T09:00:00.000Z");
    await settingsRepository.update({
      enrichmentApiKey: SENTINEL_CREDENTIAL,
      enrichmentEnabled: true,
    });
    expect((await settingsRepository.get()).enrichmentStatus).toBeUndefined();
    expect(
      (await settingsRepository.get()).enrichmentStatusAt,
    ).toBeUndefined();
    const { service, events } = exactProvider();
    const refreshed = await service.refreshPerenualSnapshot(MONSTERA_ID);
    // The content is replaced; the unset connection status stays untouched.
    expect(refreshed.fetchedAt).not.toBe("2026-12-10T09:00:00.000Z");
    const settings = await settingsRepository.get();
    expect(settings.enrichmentStatus).toBeUndefined();
    expect(settings.enrichmentStatusAt).toBeUndefined();
    expect(
      events.filter((event) => event.operation === "refreshSnapshot"),
    ).toHaveLength(1);
  });

  it("an explicit refresh consumed by a persisted block clears it and reconnects on success", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    await cachedPerenualRow(EXTERNAL_ID, "2026-12-10T09:00:00.000Z");
    await settingsRepository.update({
      enrichmentStatus: "quota",
      enrichmentStatusAt: "2026-12-11T08:00:00.000Z",
    });
    const { service, events, calls } = exactProvider();
    const refreshed = await service.refreshPerenualSnapshot(MONSTERA_ID);
    expect(refreshed.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // The block was cleared BEFORE the attempt; success writes the latest
    // connection outcome.
    expect((await settingsRepository.get()).enrichmentStatus).toBe("connected");
    expect(detailRouteCalls(calls)).toHaveLength(1); // it really attempted
    expect(
      events.filter((event) => event.operation === "refreshSnapshot"),
    ).toHaveLength(1);
  });

  it("a failed refresh preserves the entire previous snapshot with its original timestamp", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    const lastGood = await cachedPerenualRow(EXTERNAL_ID, "2026-12-10T09:00:00.000Z");
    const { service, events } = harness((url) =>
      routeOf(url).includes("species/details")
        ? ok({ message: "boom" }, 503)
        : ok(guidePageFor(EXTERNAL_ID, 1, 1)),
    );
    await expect(
      service.refreshPerenualSnapshot(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "service", status: 503 });
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toEqual(lastGood);
    expect(lastGood.fetchedAt).toBe("2026-12-10T09:00:00.000Z");
    expect((await settingsRepository.get()).enrichmentStatus).toBe("connected");
    const refreshEvents = events.filter(
      (event) => event.operation === "refreshSnapshot",
    );
    expect(refreshEvents).toHaveLength(1);
    expect(refreshEvents[0]).toMatchObject({
      outcome: "failure",
      code: "service",
      nextAction: "retryLater",
    });
  });

  it("refresh requires the same gates for content only and stays no-event when gated", async () => {
    await seedConfirmedMatch(EXTERNAL_ID);
    const lastGood = await cachedPerenualRow();
    const { service, events, calls } = exactProvider();
    await expect(
      service.refreshPerenualSnapshot(MONSTERA_ID),
    ).rejects.toMatchObject({ code: "disabled" });
    expect(calls).toHaveLength(0);
    expect(events).toHaveLength(0);
    expect(
      await careInfoRepository.bySpeciesAndSource(MONSTERA_ID, "perenual"),
    ).toEqual(lastGood);
  });

  it("a concurrent refresh and ensure share one retrieval and its event", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await seedConfirmedMatch(EXTERNAL_ID);
    const { service, events, calls } = exactProvider();
    const [refetched, ensured] = await Promise.all([
      service.refreshPerenualSnapshot(MONSTERA_ID),
      service.ensurePerenualSnapshot(MONSTERA_ID),
    ]);
    expect(ensured).toEqual(refetched);
    expect(detailRouteCalls(calls)).toHaveLength(1);
    expect(guideRouteCalls(calls)).toHaveLength(2);
    // The shared single-flight op emits ONE terminal retrieval event;
    // whichever op leads the flight, the joiner never duplicates it.
    const retrievalEvents = events.filter(
      (event) =>
        event.operation === "ensureSnapshot" ||
        event.operation === "refreshSnapshot",
    );
    expect(retrievalEvents).toHaveLength(1);
  });
});

/* ------------------------------------------------------------------ */
/* 003 US3 (T031) — external search, duplicates, preview, plan, add     */
/* ------------------------------------------------------------------ */

const SEARCH_QUERY = "window monstera";

function externalSearchHarness(): ServiceHarness {
  return harness((url) => {
    if (routeOf(url).includes("species-list")) {
      return ok({
        current_page: 1,
        last_page: 1,
        total: 2,
        data: [
          // Name-duplicate of the bundled Monstera row…
          { id: 901, common_name: "Window Monstera", scientific_name: [MONSTERA_BOTANICAL] },
          // …and an unrelated external-only species.
          { id: 902, common_name: "Starbloom Externica", scientific_name: ["Starbloom externica"] },
        ],
      });
    }
    return ok(detailsFor(901));
  });
}

describe("003 US3 external search (first page + duplicate annotation)", () => {
  it("returns the first page with origin-level duplicate annotations and one search event", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service, events, calls } = externalSearchHarness();
    const results = await service.searchExternalSpecies(`  ${SEARCH_QUERY}  `);

    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({
      id: 901,
      commonName: "Window Monstera",
      duplicateOfLocalSpeciesId: MONSTERA_ID, // exact normalized botanical match
    });
    expect(results[1]!.duplicateOfLocalSpeciesId).toBeUndefined();
    // Page 1 only.
    expect(searchRouteCalls(calls)).toHaveLength(1);
    expect(new URL(calls[0]!).searchParams.get("page")).toBe("1");
    // Only species search terms leave the device; no plant records at all.
    expect(new URL(calls[0]!).searchParams.get("q")).toBe(SEARCH_QUERY);

    const searchEvents = events.filter((event) => event.operation === "search");
    expect(searchEvents).toHaveLength(1);
    expect(searchEvents[0]).toMatchObject({ outcome: "success", nextAction: "none" });
    // The search text never enters diagnostics.
    expect(JSON.stringify(events)).not.toContain(SEARCH_QUERY);
    expectSafeEvents(events);
  });

  it("annotates duplicates by the retained provider id before the botanical name", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await db.species.put({
      id: "perenual:903",
      commonName: "Local Externica",
      botanicalName: "Localis unrelatedus",
      aliases: [],
      careBaseline: { wateringIntervalDays: 14 },
      sourceNote: "Synthetic local external-only record",
      catalogOrigin: "perenual",
      baselineOrigin: "generic",
      perenual: {
        state: "matched",
        selectedId: 903,
        candidates: [],
        matchedBy: "external",
        checkedAt: "2026-12-12T08:00:00.000Z",
      },
    });
    const { service } = harness((url) => {
      if (routeOf(url).includes("species-list")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 1,
          data: [{ id: 903, common_name: "Local Externica", scientific_name: ["Starbloom externica"] }],
        });
      }
      return ok(detailsFor(903));
    });
    const results = await service.searchExternalSpecies(SEARCH_QUERY);
    // Retained provider id 903 wins even though the botanical names differ.
    expect(results[0]!.duplicateOfLocalSpeciesId).toBe("perenual:903");
  });

  it("is gated like every other provider op: no request and no event when disabled or blocked", async () => {
    const { service, events, calls } = externalSearchHarness();
    await expect(
      service.searchExternalSpecies(SEARCH_QUERY),
    ).rejects.toMatchObject({ code: "disabled" });
    expect(calls).toHaveLength(0);
    expect(events).toHaveLength(0);

    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    await settingsRepository.update({
      enrichmentStatus: "quota",
      enrichmentStatusAt: "2026-12-11T08:00:00.000Z",
    });
    const blocked = harness(() => ok({}, 503));
    await expect(
      blocked.service.searchExternalSpecies(SEARCH_QUERY),
    ).rejects.toMatchObject({ code: "blocked" });
    expect(blocked.calls).toHaveLength(0);
    expect(blocked.events).toHaveLength(0);
  });

  it("a search failure emits exactly one sanitized failure event without the query", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const events: EnrichmentDiagnosticEvent[] = [];
    const service = createEnrichmentService({
      client: createPerenualClient({
        fetch: () => Promise.resolve(ok({ message: "boom" }, 503)),
      }),
      online: () => true,
      diagnostics: (event) => events.push(event),
    });
    await expect(
      service.searchExternalSpecies(SEARCH_QUERY),
    ).rejects.toMatchObject({ code: "service" });
    const searchEvents = events.filter((event) => event.operation === "search");
    expect(searchEvents).toHaveLength(1);
    expect(searchEvents[0]).toMatchObject({
      outcome: "failure",
      code: "service",
      httpStatus: 503,
      nextAction: "retryLater",
    });
    expect(JSON.stringify(events)).not.toContain(SEARCH_QUERY);
    expectSafeEvents(events);
  });
});

describe("003 US3 preview and starting-plan proposal (T031/T035)", () => {
  it("builds a validated draft with the exact provider watering proposal", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service, events, calls } = harness((url) => {
      if (routeOf(url).includes("species/details")) {
        return ok({ ...detailsFor(EXTERNAL_ID), watering_general_benchmark: { unit: "days", value: [10] } });
      }
      if (routeOf(url).includes("care-guide-list")) {
        return ok(guidePageFor(901, 1, 1));
      }
      return ok(guidePageFor(EXTERNAL_ID, 1, 1));
    });
    const draft = await service.previewExternalSpecies(EXTERNAL_ID);

    expect(draft.summary).toMatchObject({ id: EXTERNAL_ID, commonName: "Window Monstera" });
    expect(draft.details).toMatchObject({ externalId: EXTERNAL_ID, wateringIntervalDays: 10 });
    expect(draft.careGuides).toHaveLength(1);
    expect(draft.sourceName).toBe("Perenual");
    expect(draft.sourceUrl).toBe("https://www.perenual.com/");
    expect(draft.fetchedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(draft.proposal).toEqual({
      externalId: EXTERNAL_ID,
      wateringIntervalDays: 10,
      origin: "perenual",
      activities: ["watering"],
    });
    expect(detailRouteCalls(calls)).toHaveLength(1);
    expect(guideRouteCalls(calls)).toHaveLength(1);
    const previewEvents = events.filter((event) => event.operation === "preview");
    expect(previewEvents).toHaveLength(1);
    expect(previewEvents[0]).toMatchObject({
      outcome: "success",
      externalSpeciesId: EXTERNAL_ID,
      nextAction: "none",
    });
    expectSafeEvents(events);
  });

  it("proposes the labeled generic 14-day plan without a usable interval and accepts empty guides", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service, events } = harness((url) => {
      if (routeOf(url).includes("species/details")) {
        return ok({ ...detailsFor(EXTERNAL_ID), watering_general_benchmark: { unit: "days", value: [3, 7] } });
      }
      return ok(fixtures.careGuideEmpty); // care-guide-list → no guide
    });
    const draft = await service.previewExternalSpecies(EXTERNAL_ID);
    expect(draft.proposal).toEqual({
      externalId: EXTERNAL_ID,
      wateringIntervalDays: 14,
      origin: "generic",
      activities: ["watering"],
    });
    expect(draft.careGuides).toEqual([]);
    expect(events.filter((event) => event.operation === "preview")[0]).toMatchObject({
      operation: "preview",
      outcome: "success",
    });
  });

  it("derives the proposal from the care-guide cadence when the benchmark is absent", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service } = harness((url) => {
      if (routeOf(url).includes("species/details")) {
        const details = detailsFor(EXTERNAL_ID);
        delete details.watering_general_benchmark;
        return ok(details);
      }
      if (routeOf(url).includes("care-guide-list")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 1,
          data: [
            {
              species_id: EXTERNAL_ID,
              section: [
                {
                  id: 1969,
                  type: "watering",
                  description:
                    "Water about once a week, allowing the soil to dry out a bit between waterings.",
                },
              ],
            },
          ],
        });
      }
      return undefined;
    });
    const draft = await service.previewExternalSpecies(EXTERNAL_ID);
    // No structured benchmark → the guide's unambiguous cadence is proposed.
    expect(draft.details.wateringIntervalDays).toBeUndefined();
    expect(draft.proposal).toEqual({
      externalId: EXTERNAL_ID,
      wateringIntervalDays: 7,
      origin: "perenual",
      activities: ["watering"],
    });
  });

  it("a preview failure emits one sanitized event and leaves the connection state untouched", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service, events } = harness((url) => {
      if (routeOf(url).includes("species/details")) {
        return ok({ message: "boom" }, 503);
      }
      return ok(guidePageFor(EXTERNAL_ID, 1, 1));
    });
    await expect(
      service.previewExternalSpecies(EXTERNAL_ID),
    ).rejects.toMatchObject({ code: "service" });
    const previewEvents = events.filter((event) => event.operation === "preview");
    expect(previewEvents).toHaveLength(1);
    expect(previewEvents[0]).toMatchObject({
      outcome: "failure",
      code: "service",
      externalSpeciesId: EXTERNAL_ID,
      nextAction: "retryLater",
    });
    // Service failures never block or rewrite the stored status.
    expect((await settingsRepository.get()).enrichmentStatus).toBe("connected");
    expectSafeEvents(events);
  });
});

describe("003 US3 transactional external add (T031/T036)", () => {
  it("persists the external species, new plant, and preview snapshot in one transaction", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const existing = await addTrackedPlant();
    const beforeActivities = JSON.stringify(existing.activities);
    const { service, events } = harness((url) => {
      if (routeOf(url).includes("species/details")) {
        return ok({ ...detailsFor(EXTERNAL_ID), watering_general_benchmark: { unit: "days", value: [10] } });
      }
      return ok(guidePageFor(EXTERNAL_ID, 1, 1));
    });
    const draft = await service.previewExternalSpecies(EXTERNAL_ID);
    const plant = await service.addExternalPlant({
      draft,
      displayName: "Second window monstera",
      location: "bedroom",
      confirmedWateringIntervalDays: 10,
    });

    // Watering-only plan, confirmed interval, current-date anchor.
    expect(plant.speciesId).toBe("perenual:901");
    expect(plant.activities).toHaveLength(1);
    expect(plant.activities[0]!.type).toBe("watering");
    expect(plant.activities[0]!.intervalDays).toBe(10);
    expect(plant.activities[0]!.lastCompletedAt).toBeNull();

    const speciesRow = await speciesRepository.get("perenual:901");
    expect(speciesRow).toMatchObject({
      id: "perenual:901",
      catalogOrigin: "perenual",
      baselineOrigin: "perenual",
    });
    expect(speciesRow!.perenual).toMatchObject({
      state: "matched",
      selectedId: EXTERNAL_ID,
      matchedBy: "external",
    });
    // Optional preview snapshot cached atomically with the same transaction.
    const snapshot = await careInfoRepository.bySpeciesAndSource(
      "perenual:901",
      "perenual",
    );
    expect(snapshot!.externalSpeciesId).toBe(EXTERNAL_ID);
    expect(snapshot!.payload.careGuides).toHaveLength(1);

    // Pre-existing plants and their schedules are deeply untouched.
    const existingPlant = (await plantsRepository.get(existing.id))!;
    expect(JSON.stringify(existingPlant.activities)).toBe(beforeActivities);
    expect((await plantsRepository.list()).length).toBe(2);

    const addEvents = events.filter(
      (event) => event.operation === "addExternalPlant",
    );
    expect(addEvents).toHaveLength(1);
    expect(addEvents[0]).toMatchObject({
      outcome: "success",
      localSpeciesId: "perenual:901",
      externalSpeciesId: EXTERNAL_ID,
      nextAction: "none",
    });
    expectSafeEvents(events);
  });

  it("an edited Perenual proposal is honestly re-labeled as a generic baseline", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service } = harness((url) =>
      routeOf(url).includes("species/details")
        ? ok(detailsFor(EXTERNAL_ID)) // benchmark value [7] → proposal origin "perenual"
        : ok(guidePageFor(EXTERNAL_ID, 1, 1)),
    );
    const draft = await service.previewExternalSpecies(EXTERNAL_ID);
    expect(draft.proposal).toMatchObject({
      origin: "perenual",
      wateringIntervalDays: 7,
    });
    const editedInterval = 21; // user-confirmed value ≠ the provider's
    const plant = await service.addExternalPlant({
      draft,
      confirmedWateringIntervalDays: editedInterval,
    });
    const speciesRow = await speciesRepository.get("perenual:901");
    expect(speciesRow!.baselineOrigin).toBe("generic");
    expect(speciesRow!.careBaseline.wateringIntervalDays).toBe(editedInterval);
    expect(plant.activities[0]!.intervalDays).toBe(editedInterval);
  });

  it("a generic confirmation labels the baseline origin generic with the 14-day watering plan", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service } = harness((url) => {
      if (routeOf(url).includes("species/details")) {
        return ok({ ...detailsFor(EXTERNAL_ID), watering_general_benchmark: { unit: "days", value: [2, 9] } });
      }
      return ok(fixtures.careGuideEmpty);
    });
    const draft = await service.previewExternalSpecies(EXTERNAL_ID);
    const plant = await service.addExternalPlant({
      draft,
      confirmedWateringIntervalDays: 14,
    });
    expect(plant.activities[0]!.intervalDays).toBe(14);
    expect((await speciesRepository.get("perenual:901"))!.baselineOrigin).toBe(
      "generic",
    );
  });

  it("rejects an out-of-domain confirmed interval before any write, silently", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service, events } = harness((url) =>
      routeOf(url).includes("species/details")
        ? ok(detailsFor(EXTERNAL_ID))
        : ok(guidePageFor(EXTERNAL_ID, 1, 1)),
    );
    const draft = await service.previewExternalSpecies(EXTERNAL_ID);
    for (const invalid of [0, 121, 7.5, Number.NaN]) {
      await expect(
        service.addExternalPlant({ draft, confirmedWateringIntervalDays: invalid }),
      ).rejects.toThrow(/interval/i);
    }
    expect(await speciesRepository.get("perenual:901")).toBeUndefined();
    expect(await plantsRepository.list()).toHaveLength(0);
    expect(
      events.filter((event) => event.operation === "addExternalPlant"),
    ).toHaveLength(0); // rejected before any mutation or event
  });

  it("a mid-transaction failure rolls back with no orphan species, plant, or snapshot", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service, events } = harness((url) =>
      routeOf(url).includes("species/details")
        ? ok(detailsFor(EXTERNAL_ID))
        : ok(guidePageFor(EXTERNAL_ID, 1, 1)),
    );
    const draft = await service.previewExternalSpecies(EXTERNAL_ID);
    // Force a mid-transaction careInfo failure AFTER species+plant writes.
    const brokenSnapshot = JSON.parse(
      JSON.stringify({
        id: null, // invalid IndexedDB key → put throws
        speciesId: "perenual:901",
        sourceId: "perenual",
        sourceName: "Perenual",
        sourceUrl: "https://www.perenual.com/",
        fetchedAt: "2026-12-12T09:00:00.000Z",
        externalSpeciesId: EXTERNAL_ID,
        payload: { tips: [], careGuides: [] },
      }),
    );
    await expect(
      service.addExternalPlant({
        draft,
        confirmedWateringIntervalDays: 10,
        snapshot: brokenSnapshot,
      }),
    ).rejects.toThrow();
    expect(await speciesRepository.get("perenual:901")).toBeUndefined();
    expect(await plantsRepository.list()).toHaveLength(0);
    expect(
      await careInfoRepository.bySpeciesAndSource("perenual:901", "perenual"),
    ).toBeUndefined();
    const addEvents = events.filter(
      (event) => event.operation === "addExternalPlant",
    );
    expect(addEvents).toHaveLength(1);
    expect(addEvents[0]).toMatchObject({
      outcome: "failure",
      code: "storage",
      nextAction: "checkStorage",
    });
  });

  it("adding the same external species twice is rejected without duplicates", async () => {
    await seedConnectedConfiguration(SENTINEL_CREDENTIAL);
    const { service } = harness((url) =>
      routeOf(url).includes("species/details")
        ? ok(detailsFor(EXTERNAL_ID))
        : ok(guidePageFor(EXTERNAL_ID, 1, 1)),
    );
    const draft = await service.previewExternalSpecies(EXTERNAL_ID);
    await service.addExternalPlant({ draft, confirmedWateringIntervalDays: 10 });
    await expect(
      service.addExternalPlant({ draft, confirmedWateringIntervalDays: 10 }),
    ).rejects.toThrow(/already/i);
    // The first record is intact, no duplicate rows exist.
    const species = await db.species.toArray();
    expect(species.filter((row) => row.id === "perenual:901")).toHaveLength(1);
  });
});

