/**
 * SettingsScreen enrichment controls (003 T016, data-model.md §1,
 * contracts/enrichment-service.md → UI contracts/Settings).
 *
 * Covers masked entry, validate-before-save, failed first/replacement
 * validation, enable/disable, independent credential removal, visible safe
 * states, and the component-level notification ↔ enrichment coexistence rule
 * (Phase-2 review MAJOR: reminder toggles must not drop enrichment fields).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Dexie from "dexie";
import {
  careInfoRepository,
  db,
  ensureSeeded,
  settingsRepository,
} from "../../src/data/repositories";
import { SettingsScreen } from "../../src/components/settings/SettingsScreen";
import {
  createEnrichmentService,
  type EnrichmentService,
} from "../../src/services/enrichment";
import {
  createPerenualClient,
  type PerenualFetch,
} from "../../src/services/perenual";
import { SENTINEL_CREDENTIAL } from "../fixtures/perenual";

/** A second distinct synthetic sentinel for replacement flows. */
const REPLACEMENT_CREDENTIAL = "sentinel-not-the-saved-credential";

const LIST_BODY = {
  current_page: 1,
  last_page: 1,
  total: 1,
  data: [
    {
      id: 101,
      common_name: "Synthetic Starbloom",
      scientific_name: ["Starbloom synthetic"],
      other_name: null,
    },
  ],
};

function ok(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as unknown as Response;
}

interface Harness {
  service: EnrichmentService;
  calls: string[];
  /** Flips the provider between valid and failing responses mid-test. */
  behaveAs: "valid" | "unacceptable";
}

function harness(): Harness {
  const calls: string[] = [];
  const h = { behaveAs: "valid", calls } as Harness;
  const fetch: PerenualFetch = (url) => {
    calls.push(url);
    return Promise.resolve(
      h.behaveAs === "valid" ? ok(LIST_BODY) : ok({ message: "no" }, 401),
    );
  };
  h.service = createEnrichmentService({
    client: createPerenualClient({ fetch }),
    online: () => true,
    diagnostics: () => undefined,
  });
  return h;
}

/** Static provider: any call fails loudly — proves an action performed no I/O. */
function ioFreeService(): EnrichmentService {
  return createEnrichmentService({
    client: createPerenualClient({
      fetch: () => {
        throw new Error("this test must not touch the provider");
      },
    }),
    online: () => true,
    diagnostics: () => undefined,
  });
}

const CONNECTED_SETTINGS = {
  id: "settings" as const,
  notificationsEnabled: false,
  enrichmentApiKey: SENTINEL_CREDENTIAL,
  enrichmentEnabled: true,
  enrichmentStatus: "connected" as const,
  enrichmentStatusAt: "2026-12-10T08:00:00.000Z",
};

const CACHED_ROW = {
  id: "monstera-deliciosa::perenual",
  speciesId: "monstera-deliciosa",
  sourceId: "perenual" as const,
  sourceName: "Perenual",
  sourceUrl: "https://www.perenual.com/",
  fetchedAt: "2026-12-10T09:00:00.000Z",
  externalSpeciesId: 101,
  payload: {
    tips: [],
    speciesDetails: {
      externalId: 101,
      commonName: "Synthetic Starbloom",
      scientificNames: ["Starbloom synthetic"],
    },
    careGuides: [],
  },
};

async function freshDb(): Promise<void> {
  db.close();
  await Dexie.delete("brunq-plant-care");
  await db.open();
  await ensureSeeded();
}

beforeEach(async () => {
  await freshDb();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("SettingsScreen credential controls (003 T016)", () => {
  it("shows a masked credential field that never displays the saved key", async () => {
    await db.settings.put({ ...CONNECTED_SETTINGS });
    render(<SettingsScreen enrichment={ioFreeService()} />);

    const field = await screen.findByLabelText(/Perenual API key/i);
    expect(field).toHaveAttribute("type", "password");
    // A saved value is never rendered into the entry field (FR-002).
    expect((field as HTMLInputElement).value).toBe("");
    expect(document.body.textContent).not.toContain(SENTINEL_CREDENTIAL);
  });

  it("validates first, then stores the credential enabled and connected", async () => {
    const { service, calls } = harness();
    render(<SettingsScreen enrichment={service} />);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/Perenual API key/i), SENTINEL_CREDENTIAL);
    await user.click(screen.getByRole("button", { name: /Connect Perenual/i }));

    await screen.findByText(/Perenual connected/i);
    const saved = await settingsRepository.get();
    expect(saved.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    expect(saved.enrichmentEnabled).toBe(true);
    expect(saved.enrichmentStatus).toBe("connected");
    expect(calls).toHaveLength(1); // validation happened before any save
    // The entry field is emptied again: the value is never echoed.
    expect(
      (screen.getByLabelText(/Perenual API key/i) as HTMLInputElement).value,
    ).toBe("");
    expect(document.body.textContent).not.toContain(SENTINEL_CREDENTIAL);
  });

  it("shows a specific safe failure and saves nothing when the first validation fails", async () => {
    const h = harness();
    h.behaveAs = "unacceptable";
    const { service, calls } = h;
    const errors: string[] = [];
    vi.spyOn(console, "error").mockImplementation((...parts: unknown[]) => {
      errors.push(parts.map(String).join(" "));
    });
    render(<SettingsScreen enrichment={service} />);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/Perenual API key/i), SENTINEL_CREDENTIAL);
    await user.click(screen.getByRole("button", { name: /Connect Perenual/i }));

    await screen.findByText(/rejected this credential/i);
    const saved = await settingsRepository.get();
    expect(saved.enrichmentApiKey).toBeUndefined();
    expect(saved.enrichmentEnabled).toBe(false);
    // Safe failure surface: no raw provider error, credential, or URL is
    // rendered or logged (FR-003).
    expect(document.body.textContent).not.toContain(SENTINEL_CREDENTIAL);
    expect(document.body.textContent).not.toContain("perenual.com/api");
    expect(errors).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  it("a failed replacement validation leaves the previous configuration untouched", async () => {
    await db.settings.put({ ...CONNECTED_SETTINGS });
    const h = harness();
    h.behaveAs = "unacceptable";
    render(<SettingsScreen enrichment={h.service} />);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText(/Perenual API key/i), REPLACEMENT_CREDENTIAL);
    await user.click(screen.getByRole("button", { name: /Connect Perenual/i }));

    await screen.findByText(/rejected this credential/i);
    const saved = await settingsRepository.get();
    expect(saved.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    expect(saved.enrichmentEnabled).toBe(true);
    expect(saved.enrichmentStatus).toBe("connected");
    expect(document.body.textContent).not.toContain(REPLACEMENT_CREDENTIAL);
  });

  it("shows the validating state while the connection is being checked", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const service = createEnrichmentService({
      client: createPerenualClient({
        fetch: () => gate.then(() => ok(LIST_BODY)),
      }),
      online: () => true,
      diagnostics: () => undefined,
    });
    render(<SettingsScreen enrichment={service} />);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText(/Perenual API key/i), SENTINEL_CREDENTIAL);
    await user.click(screen.getByRole("button", { name: /Connect Perenual/i }));
    expect(await screen.findByText(/Validating credential/i)).toBeInTheDocument();
    release();
    await screen.findByText(/Perenual connected/i);
  });

  it("turning enrichment off keeps the credential and all cached content", async () => {
    await db.settings.put({ ...CONNECTED_SETTINGS });
    await careInfoRepository.upsert({ ...CACHED_ROW });
    const { service, calls } = harness();
    render(<SettingsScreen enrichment={service} />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /Turn off enrichment/i }));
    await screen.findByText(/Enrichment is off — your credential and cached content/i);

    const saved = await settingsRepository.get();
    expect(saved.enrichmentEnabled).toBe(false);
    expect(saved.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    // Cached provider content stays readable after disabling (FR-019).
    expect(
      await careInfoRepository.bySpeciesAndSource("monstera-deliciosa", "perenual"),
    ).not.toBeUndefined();
    expect(calls).toHaveLength(0); // disabling performs no provider request
  });

  it("re-enabling after a disable validates the credential again", async () => {
    await db.settings.put({ ...CONNECTED_SETTINGS, enrichmentEnabled: false });
    const h = harness();
    render(<SettingsScreen enrichment={h.service} />);
    const user = userEvent.setup();

    // An invalid attempt must keep enrichment off.
    h.behaveAs = "unacceptable";
    await user.type(await screen.findByLabelText(/Perenual API key/i), SENTINEL_CREDENTIAL);
    await user.click(screen.getByRole("button", { name: /Connect Perenual/i }));
    await screen.findByText(/rejected this credential/i);
    expect((await settingsRepository.get()).enrichmentEnabled).toBe(false);

    // A validated attempt turns it back on (data-model §1 disabled → connected).
    h.behaveAs = "valid";
    await user.clear(screen.getByLabelText(/Perenual API key/i));
    await user.type(screen.getByLabelText(/Perenual API key/i), SENTINEL_CREDENTIAL);
    await user.click(screen.getByRole("button", { name: /Connect Perenual/i }));
    await screen.findByText(/Perenual connected/i);
    expect((await settingsRepository.get()).enrichmentEnabled).toBe(true);
  });

  it("removing the credential clears the configuration but keeps cached content", async () => {
    await db.settings.put({ ...CONNECTED_SETTINGS });
    await careInfoRepository.upsert({ ...CACHED_ROW });
    render(<SettingsScreen enrichment={ioFreeService()} />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /Remove credential/i }));
    await screen.findByText(/Enter your personal Perenual API key/i);

    const saved = await settingsRepository.get();
    expect(saved.enrichmentApiKey).toBeUndefined();
    expect(saved.enrichmentEnabled).toBe(false);
    expect(saved.enrichmentStatus).toBeUndefined();
    expect(saved.enrichmentStatusAt).toBeUndefined();
    expect(
      await careInfoRepository.bySpeciesAndSource("monstera-deliciosa", "perenual"),
    ).not.toBeUndefined();
    expect(document.body.textContent).not.toContain(SENTINEL_CREDENTIAL);
  });

  it("toggling reminders preserves every enrichment field (component-level)", async () => {
    await db.settings.put({ ...CONNECTED_SETTINGS });
    render(
      <SettingsScreen
        enrichment={ioFreeService()}
        permissionRequest={async () => true}
      />,
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole("checkbox", { name: /reminders/i }));
    await waitFor(async () => {
      expect((await settingsRepository.get()).notificationsEnabled).toBe(true);
    });

    const saved = await settingsRepository.get();
    expect(saved.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    expect(saved.enrichmentEnabled).toBe(true);
    expect(saved.enrichmentStatus).toBe("connected");
    expect(saved.enrichmentStatusAt).toBe("2026-12-10T08:00:00.000Z");
  });

  it("toggling reminders off preserves every enrichment field too", async () => {
    await db.settings.put({ ...CONNECTED_SETTINGS, notificationsEnabled: true });
    render(
      <SettingsScreen
        enrichment={ioFreeService()}
        permissionRequest={async () => true}
      />,
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole("checkbox", { name: /reminders/i }));
    await waitFor(async () => {
      expect((await settingsRepository.get()).notificationsEnabled).toBe(false);
    });

    const saved = await settingsRepository.get();
    expect(saved.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    expect(saved.enrichmentEnabled).toBe(true);
    expect(saved.enrichmentStatus).toBe("connected");
    expect(saved.enrichmentStatusAt).toBe("2026-12-10T08:00:00.000Z");
  });
});

/* ------------------------------------------------------------------ */
/* 003 US2 (T026) — persisted blocks, specific states, Reconnect control */
/* ------------------------------------------------------------------ */

const BLOCKED_SETTINGS = {
  id: "settings" as const,
  notificationsEnabled: false,
  enrichmentApiKey: SENTINEL_CREDENTIAL,
  enrichmentEnabled: true,
  enrichmentStatus: "invalid" as const,
  enrichmentStatusAt: "2026-12-11T08:00:00.000Z",
};

describe("SettingsScreen blocked connection states (003 US2)", () => {
  beforeEach(async () => {
    await freshDb();
  });

  it("shows a visible, specific blocked state and offers Reconnect", async () => {
    await db.settings.put({ ...BLOCKED_SETTINGS });
    render(<SettingsScreen enrichment={ioFreeService()} />);

    expect(await screen.findByText(/credential is invalid/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reconnect/i })).not.toBeNull();
    // The saved key is never rendered, also while blocked.
    expect(document.body.textContent).not.toContain(SENTINEL_CREDENTIAL);
  });

  it("renders a quota block with its specific text", async () => {
    await db.settings.put({ ...BLOCKED_SETTINGS, enrichmentStatus: "quota" });
    render(<SettingsScreen enrichment={ioFreeService()} />);
    expect(await screen.findByText(/quota is used up/i)).toBeInTheDocument();
  });

  it("renders a plan-restriction block with its specific text", async () => {
    await db.settings.put({ ...BLOCKED_SETTINGS, enrichmentStatus: "forbidden" });
    render(<SettingsScreen enrichment={ioFreeService()} />);
    expect(await screen.findByText(/denied access/i)).toBeInTheDocument();
  });

  it("reconnect clears the block when the credential validates", async () => {
    await db.settings.put({ ...BLOCKED_SETTINGS });
    const { service, calls } = harness();
    render(<SettingsScreen enrichment={service} />);
    const user = userEvent.setup();

    // Empty input: the reconnect re-validates the SAVED credential.
    await user.click(await screen.findByRole("button", { name: /Reconnect/i }));
    await screen.findByText(/Perenual connected/i);

    const saved = await settingsRepository.get();
    expect(saved.enrichmentStatus).toBe("connected");
    expect(saved.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    expect(saved.enrichmentEnabled).toBe(true);
    expect(calls).toHaveLength(1); // one revalidation, before any write
  });

  it("a failed reconnect keeps the block intact and reports a safe failure", async () => {
    await db.settings.put({ ...BLOCKED_SETTINGS });
    const h = harness();
    h.behaveAs = "unacceptable";
    render(<SettingsScreen enrichment={h.service} />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: /Reconnect/i }));
    await screen.findByText(/rejected this credential/i);

    const saved = await settingsRepository.get();
    expect(saved.enrichmentStatus).toBe("invalid"); // block untouched by the gate
    expect(saved.enrichmentApiKey).toBe(SENTINEL_CREDENTIAL);
    expect(saved.enrichmentEnabled).toBe(true);
    expect(document.body.textContent).not.toContain(SENTINEL_CREDENTIAL);
  });
});
