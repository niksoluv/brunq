import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Dexie from "dexie";
import {
  db,
  ensureSeeded,
  plantsRepository,
  speciesRepository,
} from "../../src/data/repositories";
import { AddPlantScreen } from "../../src/components/add-plant/AddPlantScreen";
import { parseHash } from "../../src/router";
import {
  createEnrichmentService,
  type EnrichmentService,
} from "../../src/services/enrichment";
import {
  createPerenualClient,
  type PerenualFetch,
} from "../../src/services/perenual";

const MONSTERA_BOTANICAL = "Monstera deliciosa";

async function freshDb(): Promise<void> {
  db.close();
  await Dexie.delete("brunq-plant-care");
  await db.open();
  await ensureSeeded();
}

beforeEach(async () => {
  await freshDb();
  window.location.hash = "";
});

describe("AddPlantScreen (US1: FR-001, FR-002, FR-003)", () => {
  it("shows species suggestions while typing", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "monstera");
    await waitFor(() => {
      expect(screen.getByText(/Swiss Cheese Vine/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Monstera deliciosa/)).toBeInTheDocument();
  });

  it("saves a plant with a derived watering plan, no manual schedule config", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "monstera delicio");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: /Monstera/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("option", { name: /Monstera/i }));

    // Nickname + location are optional (data-model Plant.displayName/location)
    await user.click(screen.getByRole("button", { name: /Save plant/i }));

    await waitFor(async () => {
      const plants = await plantsRepository.list();
      expect(plants).toHaveLength(1);
      const saved = plants[0]!;
      expect(saved.speciesId).toBe("monstera-deliciosa");
      expect(saved.addedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const watering = saved.activities.find((a) => a.type === "watering")!;
      expect(watering.intervalDays).toBe(7); // species baseline, not user-set
      expect(saved.activities.length).toBeGreaterThanOrEqual(1);
    });
  });

  it("stores the optional nickname and location the user typed", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "pothos");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: /Pothos/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("option", { name: /Pothos/i }));
    await user.type(screen.getByLabelText("Name"), "Kitchen pothos");
    await user.type(screen.getByLabelText("Location"), "kitchen shelf");
    await user.click(screen.getByRole("button", { name: /Save plant/i }));

    await waitFor(async () => {
      const plants = await plantsRepository.list();
      expect(plants).toHaveLength(1);
      expect(plants[0]!.displayName).toBe("Kitchen pothos");
      expect(plants[0]!.location).toBe("kitchen shelf");
    });
  });

  it("enforces the 60-character limit on name and location", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "pothos");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: /Pothos/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("option", { name: /Pothos/i }));
    const name = screen.getByLabelText("Name");
    const location = screen.getByLabelText("Location");
    expect(name).toHaveAttribute("maxlength", "60");
    expect(location).toHaveAttribute("maxlength", "60");
  });

  it("tracks two plants of one species independently (US1 acceptance 3)", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();

    for (const nickname of ["First", "Second"]) {
      await user.type(screen.getByLabelText("Search species"), "snake plant");
      await waitFor(() => {
        expect(
          screen.getByRole("option", { name: /^Snake Plant —/i }),
        ).toBeInTheDocument();
      });
      await user.click(
        screen.getByRole("option", { name: /^Snake Plant —/i }),
      );
      await user.type(screen.getByLabelText("Name"), nickname);
      await user.click(screen.getByRole("button", { name: /Save plant/i }));
      await waitFor(async () => {
        expect((await plantsRepository.list()).length).toBe(
          nickname === "First" ? 1 : 2,
        );
      });
      // After the first save the screen shows the saved banner; start over.
      if (nickname === "First") {
        expect(parseHash(window.location.hash).name).toBe("plant");
        window.location.hash = "/add";
        await user.click(
          await screen.findByRole("button", { name: /Add another plant/i }),
        );
        await waitFor(() => {
          expect(screen.getByLabelText("Search species")).toBeInTheDocument();
        });
      }
    }
    const plants = await plantsRepository.list();
    expect(plants.map((p) => p.speciesId)).toEqual([
      "dracaena-trifasciata",
      "dracaena-trifasciata",
    ]);
    // Each carries its own (equal) plan and its own nickname.
    expect(plants[0]!.id).not.toBe(plants[1]!.id);
  });

  it("supports adding an unknown species with the generic fallback plan", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: /without species knowledge/i }),
    );
    await user.type(screen.getByLabelText("Name"), "Mystery Fern");
    await user.click(screen.getByRole("button", { name: /Save plant/i }));

    await waitFor(async () => {
      const plants = await plantsRepository.list();
      expect(plants).toHaveLength(1);
      const saved = plants[0]!;
      expect(saved.speciesId).toBeNull();
      // Generic conservative plan is clearly water-first and not per-species.
      const watering = saved.activities.find((a) => a.type === "watering")!;
      expect(watering.intervalDays).toBe(14);
    });
    expect(screen.getByText(/Species unknown/i)).toBeInTheDocument();
  });

  it("navigates to the plant detail page after saving (US1 acceptance 4)", async () => {
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "zz");
    await waitFor(() => {
      expect(screen.getByRole("option", { name: /ZZ Plant/i })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("option", { name: /ZZ Plant/i }));
    await user.click(screen.getByRole("button", { name: /Save plant/i }));
    await waitFor(() => {
      expect(parseHash(window.location.hash).name).toBe("plant");
    });
  });
});

/* ------------------------------------------------------------------ */
/* 003 US1 / T024 — bundled-search debounce + zero-external-request     */
/* regression (quickstart.md acceptance measurement protocol)           */
/* ------------------------------------------------------------------ */

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

describe("AddPlantScreen bundled-search regression (003 T024)", () => {
  /** Any external request is a loud failure — no call may ever happen. */
  const externalCanary = vi.fn(() =>
    Promise.reject(new Error("no external requests allowed")),
  );
  const originalWindowFetch = window.fetch;
  const originalGlobalFetch = (globalThis as { fetch?: typeof window.fetch })
    .fetch;

  beforeEach(() => {
    externalCanary.mockClear();
    window.fetch = externalCanary as typeof window.fetch;
    (globalThis as { fetch?: unknown }).fetch = externalCanary;
  });

  afterEach(() => {
    if (originalWindowFetch === undefined) {
      Reflect.deleteProperty(window, "fetch");
    } else {
      window.fetch = originalWindowFetch;
    }
    if (originalGlobalFetch === undefined) {
      Reflect.deleteProperty(globalThis, "fetch");
    } else {
      (globalThis as { fetch: unknown }).fetch = originalGlobalFetch;
    }
  });

  it("keeps the 150 ms bundled-search debounce and performs zero external requests while enrichment is disabled", async () => {
    const searchSpy = vi.spyOn(speciesRepository, "search");
    render(<AddPlantScreen />);
    const user = userEvent.setup();
    const input = screen.getByLabelText("Search species");

    // One keystroke: nothing may run before the debounce fires. The zero
    // search calls are asserted ONE timer tick after typing, so the check
    // stays monotone-safe (only an instant/`0 ms` debounce could break it,
    // while worker slowdown can never make it fail — no fixed waits).
    await user.type(input, "m");
    await sleep(0);
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
    expect(searchSpy).not.toHaveBeenCalled();
    // …then exactly one debounced bundled search — polled, because the
    // side effect can land one React commit after the timer under load.
    await waitFor(() => expect(searchSpy).toHaveBeenCalledTimes(1));
    expect(searchSpy).toHaveBeenCalledWith("m");

    // Further keystrokes restart the debounce: one timer tick after typing
    // there is still no intermediate search, and exactly ONE further search
    // runs with the settled query "mo".
    await user.type(input, "o");
    await sleep(0);
    expect(searchSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(searchSpy).toHaveBeenCalledTimes(2));
    expect(searchSpy).toHaveBeenLastCalledWith("mo");

    // The bundled journey never touches the provider with enrichment off.
    expect(externalCanary).not.toHaveBeenCalled();
  });
});

/* ------------------------------------------------------------------ */
/* 003 US3 (T032) — combined bundled/external discovery + plan review   */
/* ------------------------------------------------------------------ */

const EXTERNAL_ID_B = 902;

function ok(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as unknown as Response;
}

function detailsBodyFor(externalId: number, benchmark?: { unit: string; value: number[] }): unknown {
  return {
    id: externalId,
    common_name: "Starbloom Externica",
    scientific_name: ["Starbloom externica"],
    description: "A synthetic external starbloom description.",
    family: "Synthetaceae",
    cycle: "Perennial",
    watering: "Average water needs",
    ...(benchmark !== undefined ? { watering_general_benchmark: benchmark } : {}),
  };
}

function guideBodyFor(externalId: number): unknown {
  return {
    current_page: 1,
    last_page: 1,
    total: 1,
    data: [
      {
        species_id: externalId,
        section: [
          { id: 8001, type: "watering", description: "External watering guidance for the preview." },
        ],
      },
    ],
  };
}

function providerHarness(
  respond: (url: URL, callIndex: number) => Response | undefined,
): { service: EnrichmentService; calls: string[] } {
  const calls: string[] = [];
  const fetch: PerenualFetch = (url) => {
    calls.push(url);
    const parsed = new URL(url);
    return Promise.resolve(respond(parsed, calls.length) ?? ok({}, 500));
  };
  const service = createEnrichmentService({
    client: createPerenualClient({ fetch }),
    online: () => true,
    diagnostics: () => undefined,
  });
  return { service, calls };
}

async function seedExternalConfiguration(): Promise<void> {
  await db.settings.put({
    id: "settings",
    notificationsEnabled: false,
    enrichmentApiKey: "sentinel-not-a-real-credential",
    enrichmentEnabled: true,
    enrichmentStatus: "connected",
    enrichmentStatusAt: "2026-12-12T08:00:00.000Z",
  });
}

describe("AddPlantScreen external discovery (003 T032/T037/T038)", () => {
  beforeEach(async () => {
    await freshDb();
    await db.settings.clear();
    window.location.hash = "";
  });

  it("shows bundled and external options with collision-free ids and origin labels", async () => {
    await seedExternalConfiguration();
    const { service } = providerHarness((url) => {
      if (url.searchParams.has("q")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 1,
          data: [{ id: EXTERNAL_ID_B, common_name: "Starbloom Externica", scientific_name: ["Starbloom externica"] }],
        });
      }
      return ok({ current_page: 1, last_page: 1, total: 0, data: [] }); // validate-key call
    });
    render(<AddPlantScreen enrichment={service} />);
    const user = userEvent.setup();

    await user.type(screen.getByLabelText("Search species"), "starbloom");
    const option = await screen.findByRole("option", { name: /Starbloom Externica/ });
    expect(document.querySelectorAll('[role="option"]')).toHaveLength(1);
    expect(option.textContent).toContain("Perenual external species");
  });

  it("keeps bundled search working and labels bundled origin (fallback preserved)", async () => {
    await seedExternalConfiguration();
    render(<AddPlantScreen enrichment={providerHarness(() => ok({}, 503)).service} />);
    const user = userEvent.setup();
    // Even with a failing provider, the bundled flow is untouched.
    await user.type(screen.getByLabelText("Search species"), "monstera del");
    const option = await screen.findByRole("option", { name: /Monstera/i });
    expect(option.textContent).toContain("Bundled catalog");
  });

  it("labels a likely bundled duplicate and routes it into the existing species flow", async () => {
    await seedExternalConfiguration();
    const { service } = providerHarness((url) => {
      if (url.searchParams.has("q")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 1,
          data: [{ id: 901, common_name: "Window Monstera", scientific_name: [MONSTERA_BOTANICAL] }],
        });
      }
      return ok({ current_page: 1, last_page: 1, total: 0, data: [] });
    });
    render(<AddPlantScreen enrichment={service} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "window monstera");
    await user.click(await screen.findByRole("option", { name: /Window Monstera/ }));

    // The duplicate focuses the existing bundled species flow (the species
    // label and the botanical name live in separate text nodes).
    expect(await screen.findByText(/Monstera \(Monstera deliciosa\)/i)).toBeInTheDocument();
  });

  it("previews external details/guides with attribution before saving", async () => {
    await seedExternalConfiguration();
    const { service } = providerHarness((url) => {
      if (url.pathname.includes("species/details")) {
        return ok(detailsBodyFor(Number(url.pathname.split("/").pop()), { unit: "days", value: [7] }));
      }
      if (url.pathname.includes("care-guide-list")) {
        return ok(guideBodyFor(Number(url.searchParams.get("species_id"))));
      }
      if (url.searchParams.has("q")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 1,
          data: [{ id: EXTERNAL_ID_B, common_name: "Starbloom Externica", scientific_name: ["Starbloom externica"] }],
        });
      }
      return ok({ current_page: 1, last_page: 1, total: 0, data: [] });
    });
    render(<AddPlantScreen enrichment={service} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "starbloom");
    await user.click(await screen.findByRole("option", { name: /Starbloom Externica/ }));

    expect(await screen.findByText(/A synthetic external starbloom description\./)).toBeInTheDocument();
    expect(screen.getByText(/External watering guidance for the preview\./)).toBeInTheDocument();
    expect(screen.getByText(/Source: Perenual/)).toBeInTheDocument();
    expect(screen.getByText(/https:\/\/www\.perenual\.com\//)).toBeInTheDocument();
    // Source-labeled plan review with the provider-supplied interval.
    expect(screen.getByText(/Perenual-supplied watering interval/i)).toBeInTheDocument();
    expect(screen.getByText(/7 days/)).toBeInTheDocument();
  });

  it("labels the generic 14-day proposal as a generic starting point", async () => {
    await seedExternalConfiguration();
    const { service } = providerHarness((url) => {
      if (url.pathname.includes("species/details")) {
        return ok(detailsBodyFor(903, { unit: "days", value: [2, 9] })); // range → generic
      }
      if (url.pathname.includes("care-guide-list")) {
        return ok(guideBodyFor(903));
      }
      if (url.searchParams.has("q")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 1,
          data: [{ id: 903, common_name: "Starbloom Externica", scientific_name: ["Starbloom externica"] }],
        });
      }
      return ok({ current_page: 1, last_page: 1, total: 0, data: [] });
    });
    render(<AddPlantScreen enrichment={service} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "starbloom");
    await user.click(await screen.findByRole("option", { name: /Starbloom Externica/ }));

    expect(await screen.findByText(/Generic starting point/i)).toBeInTheDocument();
    expect(screen.getByText(/water every 14 days/i)).toBeInTheDocument();
  });

  it("saves an external plant with the confirmed plan and navigates to its page", async () => {
    await seedExternalConfiguration();
    const { service } = providerHarness((url) => {
      if (url.pathname.includes("species/details")) {
        return ok(detailsBodyFor(EXTERNAL_ID_B));
      }
      if (url.pathname.includes("care-guide-list")) {
        return ok(guideBodyFor(EXTERNAL_ID_B));
      }
      if (url.searchParams.has("q")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 1,
          data: [{ id: EXTERNAL_ID_B, common_name: "Starbloom Externica", scientific_name: ["Starbloom externica"] }],
        });
      }
      return ok({ current_page: 1, last_page: 1, total: 0, data: [] });
    });
    render(<AddPlantScreen enrichment={service} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "starbloom");
    await user.click(await screen.findByRole("option", { name: /Starbloom Externica/ }));
    await waitFor(() => {
      expect(screen.getByLabelText(/Watering interval/i)).toBeInTheDocument();
    });
    // Edit the confirmed interval to another valid value before saving.
    const interval = screen.getByLabelText(/Watering interval/i);
    await user.clear(interval);
    await user.type(interval, "10");
    await user.type(screen.getByLabelText("Name"), "Fernmark pot");
    await user.click(screen.getByRole("button", { name: /Save plant/i }));

    await waitFor(async () => {
      const plants = await plantsRepository.list();
      expect(plants).toHaveLength(1);
      const saved = plants[0]!;
      expect(saved.speciesId).toBe("perenual:902");
      expect(saved.displayName).toBe("Fernmark pot");
      const watering = saved.activities.find((a) => a.type === "watering")!;
      expect(watering.intervalDays).toBe(10);
    });
    await waitFor(() => {
      expect(parseHash(window.location.hash).name).toBe("plant");
    });
    const species = await speciesRepository.get("perenual:902");
    expect(species!.catalogOrigin).toBe("perenual");
  });

  it("keeps bundled and unknown-species fallback working on external preview failure", async () => {
    await seedExternalConfiguration();
    const { service } = providerHarness((url) => {
      if (url.pathname.includes("species/details")) {
        return ok({ message: "boom" }, 503);
      }
      if (url.searchParams.has("q")) {
        return ok({
          current_page: 1,
          last_page: 1,
          total: 1,
          data: [{ id: EXTERNAL_ID_B, common_name: "Starbloom Externica", scientific_name: ["Starbloom externica"] }],
        });
      }
      return ok({ current_page: 1, last_page: 1, total: 0, data: [] });
    });
    render(<AddPlantScreen enrichment={service} />);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "starbloom");
    await user.click(await screen.findByRole("option", { name: /Starbloom Externica/ }));

    // Specific, safe preview failure visible (contract: preview unavailable
    // → the user can still add through the local flows).
    expect(await screen.findByText(/Perenual has a service problem/i)).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /without species knowledge/i }),
    );
    await user.type(screen.getByLabelText("Name"), "Mystery fern");
    await user.click(screen.getByRole("button", { name: /Save plant/i }));
    await waitFor(async () => {
      const plants = await plantsRepository.list();
      expect(plants).toHaveLength(1);
      expect(plants[0]!.speciesId).toBeNull();
      expect(plants[0]!.activities.find((a) => a.type === "watering")!.intervalDays).toBe(14);
    });
  });
});
