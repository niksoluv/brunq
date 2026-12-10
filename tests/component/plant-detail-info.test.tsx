import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLiveQuery } from "dexie-react-hooks";
import {
  careInfoRepository,
  db,
  ensureSeeded,
  plantsRepository,
  settingsRepository,
  speciesRepository,
  type CareInfoRow,
  type PlantRow,
  type SpeciesRow,
} from "../../src/data/repositories";
import { InfoSection } from "../../src/components/plant-detail/InfoSection";
import {
  createEnrichmentService,
  type EnrichmentService,
} from "../../src/services/enrichment";
import {
  createPerenualClient,
  PerenualError,
  type PerenualFetch,
} from "../../src/services/perenual";

async function monsteraRow() {
  await ensureSeeded();
  const species = await speciesRepository.get("monstera-deliciosa");
  if (species === undefined) throw new Error("seed catalog missing");
  return species;
}

async function addPlant(withSpecies: boolean): Promise<PlantRow> {
  const row: PlantRow = {
    id: "info-plant",
    speciesId: withSpecies ? "monstera-deliciosa" : null,
    displayName: "Big monstera",
    addedAt: "2026-12-01",
    activities: [],
  };
  await plantsRepository.add(row);
  return row;
}

function setOnline(value: boolean): void {
  Object.defineProperty(window.navigator, "onLine", {
    value,
    configurable: true,
  });
}

beforeEach(async () => {
  await ensureSeeded();
  await db.careInfo.clear();
  await db.plants.clear();
});

afterEach(() => {
  Reflect.deleteProperty(window.navigator, "onLine");
});

describe("InfoSection (US3: FR-008..FR-010)", () => {
  it("shows care info with visible attribution for a catalog species", async () => {
    const species = await monsteraRow();
    const plant = await addPlant(true);
    render(<InfoSection plant={plant} species={species} />);
    expect(await screen.findByText(/Bright, indirect light/)).toBeInTheDocument();
    expect(
      (await screen.findAllByText(/Water thoroughly/i)).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/Source:/i)).toBeInTheDocument();
    expect(screen.getByText(/brunq bundled catalog/i)).toBeInTheDocument();
    expect(screen.getByText(/Fetched:/i)).toBeInTheDocument();
  });

  it("shows cached info plus an offline banner when the device is offline", async () => {
    const species = await monsteraRow();
    const plant = await addPlant(true);
    // Pre-seed cache, then go offline: nothing may silently break.
    await setOnline(false);
    render(<InfoSection plant={plant} species={species} />);
    expect(await screen.findByText(/Offline/i)).toBeInTheDocument();
    expect(await screen.findByText(/Bright, indirect light/)).toBeInTheDocument();
    expect(screen.getByText(/Fetched:/i)).toBeInTheDocument();
  });

  it("shows the species-unknown empty state without pretending species tips", async () => {
    const plant = await addPlant(false);
    render(<InfoSection plant={plant} species={null} />);
    expect(await screen.findByText(/No tips yet/i)).toBeInTheDocument();
  });
});

/* ------------------------------------------------------------------ */
/* 003 US1 — separate bundled / Perenual sections, picker, safe states  */
/* ------------------------------------------------------------------ */

const MONSTERA_ID = "monstera-deliciosa";
const MONSTERA_BOTANICAL = "Monstera deliciosa";

function ok(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

interface RawGuideSectionValue {
  id: number;
  type: string;
  description: string;
}

function detailsBody(externalId: number): unknown {
  return {
    id: externalId,
    common_name: "Window Monstera",
    scientific_name: [MONSTERA_BOTANICAL],
    description: "A synthetic window monstera description.",
    family: "Araceae",
    type: "Climbing evergreen",
    cycle: "Perennial",
    watering: "Average water needs",
    sunlight: ["Bright indirect"],
    care_level: "Easy",
  };
}

function guideBody(externalId: number, sections: RawGuideSectionValue[]): unknown {
  return { current_page: 1, last_page: 1, total: 1, data: [{ species_id: externalId, section: sections }] };
}

/** Live-wired detail harness: mirrors PlantDetailScreen's species query so a
 *  persisted selection immediately reaches the rendered InfoSection. */
function DetailHarness(props: { plantId: string; enrichment: EnrichmentService }) {
  const plant = useLiveQuery(
    async () => (await plantsRepository.get(props.plantId)) ?? null,
    [props.plantId],
    null,
  );
  const species = useLiveQuery(
    async () =>
      plant?.speciesId == null ? null : speciesRepository.get(plant.speciesId),
    [plant?.speciesId],
    undefined,
  );
  if (plant === null || plant === undefined || species === undefined || species === null) {
    return <p>loading…</p>;
  }
  return <InfoSection plant={plant} species={species} enrichment={props.enrichment} />;
}

function stubService(overrides: Record<string, unknown> = {}): EnrichmentService {
  return {
    connectPerenual: vi.fn(async () => undefined),
    disablePerenual: vi.fn(async () => undefined),
    removePerenualCredential: vi.fn(async () => undefined),
    resolvePerenualMatch: vi.fn(async () => {
      throw new Error("resolvePerenualMatch not expected in this test");
    }),
    selectPerenualMatch: vi.fn(async () => undefined),
    ensurePerenualSnapshot: vi.fn(async () => null),
    ...overrides,
  } as unknown as EnrichmentService;
}

async function seedMatchRecord(match: SpeciesRow["perenual"]): Promise<void> {
  await db.species.update(MONSTERA_ID, { perenual: match });
}

async function seedBundledRow(fetchedAt = "2026-12-08T10:00:00.000Z"): Promise<CareInfoRow> {
  const row: CareInfoRow = {
    id: `${MONSTERA_ID}::bundled`,
    speciesId: MONSTERA_ID,
    sourceId: "bundled",
    sourceName: "brunq bundled catalog",
    sourceUrl: "app://bundled-catalog",
    fetchedAt,
    payload: {
      watering: "Water thoroughly when the top 3-5 cm of soil dries out.",
      light: "Bright, indirect light.",
      temperature: "18–29 °C",
      tips: ["Wipe leaves monthly."],
    },
  };
  await careInfoRepository.upsert(row);
  return row;
}

function perenualRowFixture(options: {
  externalId?: number;
  fetchedAt?: string;
  details?: {
    externalId: number;
    commonName: string;
    scientificNames: string[];
    description?: string;
  };
  careGuides: unknown[];
}): CareInfoRow {
  const externalId = options.externalId ?? 901;
  return {
    id: `${MONSTERA_ID}::perenual`,
    speciesId: MONSTERA_ID,
    sourceId: "perenual",
    sourceName: "Perenual",
    sourceUrl: "https://www.perenual.com/",
    fetchedAt: options.fetchedAt ?? "2026-12-10T09:00:00.000Z",
    externalSpeciesId: externalId,
    payload: {
      tips: [],
      speciesDetails:
        options.details ?? {
          externalId,
          commonName: "Window Monstera",
          scientificNames: [MONSTERA_BOTANICAL],
          description: "A synthetic window monstera description.",
        },
      careGuides: options.careGuides as CareInfoRow["payload"]["careGuides"],
    },
  };
}

async function seedEnabledEnrichment(): Promise<void> {
  await settingsRepository.update({
    enrichmentApiKey: "sentinel-not-a-real-credential",
    enrichmentEnabled: true,
    enrichmentStatus: "connected",
    enrichmentStatusAt: "2026-12-10T08:00:00.000Z",
  });
}

function fixtureProvider(
  respond: (url: URL, callIndex: number) => Response | undefined,
): { service: EnrichmentService; calls: string[] } {
  const calls: string[] = [];
  const fetch: PerenualFetch = (url) => {
    calls.push(url);
    const parsed = new URL(url);
    return Promise.resolve(
      respond(parsed, calls.length) ?? ok({}, 500),
    );
  };
  const service = createEnrichmentService({
    client: createPerenualClient({ fetch }),
    online: () => true,
    diagnostics: () => undefined,
  });
  return { service, calls };
}
describe("InfoSection Perenual enrichment (003 US1)", () => {
  beforeEach(async () => {
    await ensureSeeded();
    await db.careInfo.clear();
    await db.plants.clear();
    // The enrichment preference of one test must not leak into the next.
    await db.settings.clear();
  });

  it("renders bundled and Perenual sections side by side with separate attribution", async () => {
    await seedBundledRow();
    await seedMatchRecord({
      state: "matched",
      selectedId: 901,
      candidates: [],
      matchedBy: "botanical",
      checkedAt: "2026-12-10T08:30:00.000Z",
    });
    await careInfoRepository.upsert(
      perenualRowFixture({
        fetchedAt: "2026-12-10T09:00:00.000Z",
        careGuides: [
          {
            id: "7100",
            type: "watering",
            description: "Soak the soil, then let the top layer dry.",
          },
        ],
      }),
    );
    const plant = await addPlant(true);
    render(<DetailHarness plantId={plant.id} enrichment={stubService()} />);

    // Bundled advice stays visible…
    expect(await screen.findByText(/Bright, indirect light/)).toBeInTheDocument();
    expect(screen.getByText(/Source: brunq bundled catalog/i)).toBeInTheDocument();
    // …together with the Perenual section, attributed separately.
    expect(await screen.findByText(/A synthetic window monstera description/)).toBeInTheDocument();
    expect(screen.getByText(/Source: Perenual/i)).toBeInTheDocument();
    expect(screen.getByText(/https:\/\/www\.perenual\.com\//)).toBeInTheDocument();
    // Both retrieval lines coexist: no newest-across-sources choice.
    expect(screen.getAllByText(/Fetched:/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Soak the soil, then let the top layer dry\./)).toBeInTheDocument();
    const bundled = screen.getByText(/Source: brunq bundled catalog/i);
    const external = screen.getByText(/Source: Perenual/i);
    expect(bundled).not.toBe(external);
  });

  it("renders Perenual details and guides as plain text with no HTML rendering", async () => {
    await seedMatchRecord({
      state: "matched",
      selectedId: 901,
      candidates: [],
      matchedBy: "botanical",
      checkedAt: "2026-12-10T08:30:00.000Z",
    });
    await careInfoRepository.upsert(
      perenualRowFixture({
        details: {
          externalId: 901,
          commonName: "Window Monstera",
          scientificNames: [MONSTERA_BOTANICAL],
          description: "Synthetic text with <b>bold</b> markup.",
        },
        careGuides: [
          {
            id: "7101",
            type: "pruning",
            description: "Trim with <i>clean</i> tools only.",
          },
        ],
      }),
    );
    const plant = await addPlant(true);
    const { container } = render(
      <DetailHarness plantId={plant.id} enrichment={stubService()} />,
    );

    expect(await screen.findByText(/Synthetic text with <b>bold<\/b> markup\./)).toBeInTheDocument();
    expect(await screen.findByText(/Trim with <i>clean<\/i> tools only\./)).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("i")).toBeNull();
  });

  it("offers only persisted candidates for an ambiguous match and loads content after selection", async () => {
    await seedMatchRecord({
      state: "needsSelection",
      candidates: [
        {
          id: 901,
          commonName: "Window Monstera",
          scientificNames: [MONSTERA_BOTANICAL],
          otherNames: [],
        },
        {
          id: 902,
          commonName: "Fruit Monstera",
          scientificNames: [MONSTERA_BOTANICAL],
          otherNames: [],
        },
      ],
      checkedAt: "2026-12-10T08:30:00.000Z",
    });
    const { service, calls } = fixtureProvider((url) => {
      if (url.pathname.includes("species-list")) {
        return ok({ current_page: 1, last_page: 1, total: 0, data: [] });
      }
      if (url.pathname.includes("species/details")) {
        return ok(detailsBody(Number(url.pathname.split("/").pop())));
      }
      if (url.pathname.includes("care-guide-list")) {
        return ok(
          guideBody(Number(url.searchParams.get("species_id")), [
            {
              id: 7102,
              type: "watering",
              description: "Selected-candidate watering guidance.",
            },
          ]),
        );
      }
      return undefined;
    });
    const plant = await addPlant(true);
    render(<DetailHarness plantId={plant.id} enrichment={service} />);

    // The picker lists both persisted candidates with their botanical names.
    const picker = await screen.findByRole("group", { name: /Possible Perenual matches/i });
    expect(within(picker).getByRole("radio", { name: /Window Monstera/ })).toBeInTheDocument();
    expect(within(picker).getByRole("radio", { name: /Fruit Monstera/ })).toBeInTheDocument();
    expect(within(picker).getAllByRole("radio").length).toBe(2);
    // No species content is fetched or rendered before the user selects.
    expect(screen.queryByText(/Selected-candidate watering guidance/)).not.toBeInTheDocument();
    expect(calls.filter((call) => call.includes("species/details"))).toHaveLength(0);

    await seedEnabledEnrichment();
    await userEvent.setup().click(
      within(picker).getByRole("radio", { name: /Fruit Monstera/ }),
    );

    // The persisted selection is remembered: matched/user on the species row.
    await waitFor(async () => {
      const stored = (await speciesRepository.get(MONSTERA_ID))?.perenual;
      expect(stored).toMatchObject({
        state: "matched",
        selectedId: 902,
        matchedBy: "user",
        candidates: [],
      });
    });
    // Content is retrieved only AFTER the selection.
    expect(await screen.findByText(/Selected-candidate watering guidance/)).toBeInTheDocument();
    const detailCalls = calls.filter((call) => call.includes("species/details"));
    expect(detailCalls).toHaveLength(1);
    expect(new URL(detailCalls[0]!).pathname.endsWith("/902")).toBe(true);
    expect(await speciesRepository.get(MONSTERA_ID)).toBeDefined();
  });

  it("explains a no-match state, keeps bundled advice, and offers explicit match retry", async () => {
    await seedMatchRecord({
      state: "none",
      candidates: [],
      checkedAt: "2026-12-10T08:30:00.000Z",
    });
    await seedBundledRow();
    const resolvePerenualMatch = vi.fn(
      async () => {
        const none: SpeciesRow["perenual"] = {
          state: "none",
          candidates: [],
          checkedAt: "2026-12-10T10:00:00.000Z",
        };
        return none;
      },
    );
    const service = stubService({ resolvePerenualMatch });
    const plant = await addPlant(true);
    render(
      <DetailHarness plantId={plant.id} enrichment={service} />,
    );

    expect(await screen.findByText(/no external match/i)).toBeInTheDocument();
    // Bundled advice remains available (FR-012).
    expect(await screen.findByText(/Bright, indirect light/)).toBeInTheDocument();
    // Species content was never fetched (no details to show).
    expect(screen.queryByText(/synthetic window monstera/i)).not.toBeInTheDocument();

    // Only an explicit action repeats the lookup.
    await userEvent.setup().click(await screen.findByRole("button", { name: /Try matching again/i }));
    expect(resolvePerenualMatch).toHaveBeenCalledWith(MONSTERA_ID, { retry: true });
  });

  it("shows a specific empty-guide message while the details remain visible", async () => {
    await seedMatchRecord({
      state: "matched",
      selectedId: 901,
      candidates: [],
      matchedBy: "botanical",
      checkedAt: "2026-12-10T08:30:00.000Z",
    });
    await careInfoRepository.upsert(
      perenualRowFixture({ careGuides: [] }),
    );
    const plant = await addPlant(true);
    render(<DetailHarness plantId={plant.id} enrichment={stubService()} />);

    expect(await screen.findByText(/A synthetic window monstera description/)).toBeInTheDocument();
    expect(
      await screen.findByText(/Perenual has no care guide for this species/),
    ).toBeInTheDocument();
  });

  it("surfaces a provider failure as a terminal safe message without raw error logging", async () => {
    await seedMatchRecord({
      state: "matched",
      selectedId: 901,
      candidates: [],
      matchedBy: "botanical",
      checkedAt: "2026-12-10T08:30:00.000Z",
    });
    await seedEnabledEnrichment();
    const logs: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...parts: unknown[]) => {
      logs.push(parts.map((part) => String(part)).join(" "));
    });
    vi.spyOn(console, "warn").mockImplementation((...parts: unknown[]) => {
      logs.push(parts.map((part) => String(part)).join(" "));
    });
    const service = stubService({
      ensurePerenualSnapshot: vi.fn(async () => {
        throw new PerenualError("service", "getSpeciesDetails", 500);
      }),
    });
    const plant = await addPlant(true);
    render(<DetailHarness plantId={plant.id} enrichment={service} />);

    expect(await screen.findByText(/Perenual has a service problem/i)).toBeInTheDocument();
    // No raw error, status, or module path reaches the console or the screen.
    expect(document.body.textContent).not.toContain("500");
    expect(logs.join("\n")).not.toContain("service problem");
    expect(logs.join("\n")).not.toContain("getSpeciesDetails");
  });

  it("makes no snapshot request while enrichment is off and shows its state", async () => {
    await seedMatchRecord({
      state: "matched",
      selectedId: 901,
      candidates: [],
      matchedBy: "botanical",
      checkedAt: "2026-12-10T08:30:00.000Z",
    });
    const service = stubService();
    const plant = await addPlant(true);
    render(<DetailHarness plantId={plant.id} enrichment={service} />);

    expect(await screen.findByText(/Perenual enrichment is off/i)).toBeInTheDocument();
    expect(service.ensurePerenualSnapshot).not.toHaveBeenCalled();
    // Bundled advice is unrestricted by enrichment state.
    expect(await screen.findByText(/Bright, indirect light/)).toBeInTheDocument();
  });

  it("serves cached Perenual content with its original timestamp while offline", async () => {
    await seedMatchRecord({
      state: "matched",
      selectedId: 901,
      candidates: [],
      matchedBy: "botanical",
      checkedAt: "2026-12-10T08:30:00.000Z",
    });
    await careInfoRepository.upsert(
      perenualRowFixture({ fetchedAt: "2026-12-10T09:00:00.000Z", careGuides: [
        { id: "7100", type: "watering", description: "Cached watering guidance." },
      ] }),
    );
    await seedEnabledEnrichment();
    const service = stubService();
    setOnline(false);
    const plant = await addPlant(true);
    render(<DetailHarness plantId={plant.id} enrichment={service} />);

    expect(await screen.findByText(/Cached watering guidance\./)).toBeInTheDocument();
    expect(screen.getByText(/2026-12-10T09:00:00\.000Z/)).toBeInTheDocument();
    // A cache hit performs no request at all (FR-010).
    expect(service.ensurePerenualSnapshot).not.toHaveBeenCalled();
  });
});
