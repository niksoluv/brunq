/**
 * Care information + Perenual enrichment orchestration (003, feature 003
 * phase 3 — contracts/enrichment-service.md).
 *
 * The bundled catalog stays authoritative and network-free: `getCareInfo`
 * reads/writes only the bundled cache row (`<localSpeciesId>::bundled`) and is
 * independent of every Perenual operation (research §R4). Provider work is
 * orchestrated here and NEVER rendered raw: failures leave as sanitized
 * `PerenualError`s or `EnrichmentGateError`s, and every provider-I/O or
 * persistent-mutation operation emits exactly one terminal structured event
 * with safe fields only.
 */
import type { PerenualErrorCode } from "./perenual";
import { createPerenualClient, PerenualError, type PerenualClient } from "./perenual";
import {
  findExternalDuplicate,
  proposalForDetails,
  resolveBotanicalMatch,
  type StartingPlanProposal,
} from "./perenual-mapping";
import { addExternalSpeciesWithPlant, careInfoRepository, plantsRepository, replaceSpeciesMatch, settingsRepository, speciesRepository, newId, type CareGuideSection, type CareInfoRow, type EnrichmentStatus, type ExternalSpeciesSummary, type PerenualMatch, type PerenualSpeciesDetails, type PlantRow, type SpeciesRow } from "../data/repositories";
import { adjustActivity, createCarePlan, MAX_INTERVAL_DAYS, todayISO } from "../domain/schedule";
import type { ActivityType, ISODate } from "../domain/types";

export interface CareInfoPayload {
  watering?: string;
  light?: string;
  temperature?: string;
  tips: string[];
}

export interface CareInfoResult {
  speciesId: string;
  sourceId: CareInfoRow["sourceId"];
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
  payload: CareInfoPayload;
}

export interface CareInfoPort {
  bySpecies(species: SpeciesRow): Promise<CareInfoResult | null>;
}

const BUNDLED_SOURCE: Pick<CareInfoResult, "sourceId" | "sourceName" | "sourceUrl"> = {
  sourceId: "bundled",
  sourceName: "brunq bundled catalog",
  sourceUrl: "app://bundled-catalog",
};

const LIGHT_SENTENCE: Record<NonNullable<SpeciesRow["careBaseline"]["lightLevel"]>, string> = {
  low: "Tolerates lower light conditions.",
  medium: "Moderate, indirect light.",
  bright: "Bright, indirect light.",
  brightDirect: "Bright place with some direct sun.",
};

/** Derives attributed species info purely from the bundled baseline (FR-008). */
export async function bundledCareInfo(
  species: SpeciesRow,
): Promise<CareInfoResult | null> {
  const baseline = species.careBaseline;
    const light =
      baseline.lightNote ??
      (baseline.lightLevel !== undefined
        ? LIGHT_SENTENCE[baseline.lightLevel]
        : undefined);
    const temperature =
      baseline.temperatureMinC !== undefined && baseline.temperatureMaxC !== undefined
        ? `${baseline.temperatureMinC}–${baseline.temperatureMaxC} °C`
        : undefined;
    const tips = [
      baseline.waterNote,
      "Check the soil with your finger before the next watering — the app's schedule stays adjustable per plant.",
    ].filter((tip): tip is string => typeof tip === "string");
    if (light === undefined && temperature === undefined && tips.length === 0) {
      return null;
    }
    return {
      speciesId: species.id,
      ...BUNDLED_SOURCE,
      fetchedAt: new Date().toISOString(),
      payload: {
        watering: baseline.waterNote ?? `Water roughly every ${baseline.wateringIntervalDays} days.`,
        ...(light !== undefined ? { light } : {}),
        ...(temperature !== undefined ? { temperature } : {}),
        tips,
      },
    };
}

/**
 * Bundled cache read-and-derive (FR-010): serves the cached BUNDLED row when
 * present; otherwise derives it from the bundled baseline and stores it under
 * `<speciesId>::bundled`. Never picks a row across sources — bundled and
 * Perenual cache entries are read independently (data-model.md §3).
 */
export async function getCareInfo(species: SpeciesRow): Promise<CareInfoRow> {
  const cached = await careInfoRepository.bySpeciesAndSource(species.id, "bundled");
  if (cached !== undefined) return cached;

  const derived = await bundledCareInfo(species);
  if (derived === null) {
    throw new Error(`No care information available for ${species.id}`);
  }
  const row: CareInfoRow = {
    id: `${species.id}::${derived.sourceId}`,
    speciesId: species.id,
    sourceId: derived.sourceId,
    sourceName: derived.sourceName,
    sourceUrl: derived.sourceUrl,
    fetchedAt: derived.fetchedAt,
    payload: derived.payload,
  };
  await careInfoRepository.upsert(row);
  return row;
}

/* ------------------------------------------------------------------ */
/* structured diagnostics (contracts/enrichment-service.md)            */
/* ------------------------------------------------------------------ */

/** Sanitized terminal event operations (contract field union). */
export type EnrichmentOperation =
  | "connect"
  | "disable"
  | "removeCredential"
  | "match"
  | "selectMatch"
  | "ensureSnapshot"
  | "refreshSnapshot"
  | "search"
  | "preview"
  | "addExternalPlant"
  | "addActivity"
  | "importBackup";

export type EnrichmentOutcome =
  | "success"
  | "failure"
  | "blocked"
  | "needsSelection"
  | "none";

export interface EnrichmentDiagnosticEvent {
  operation: EnrichmentOperation;
  outcome: EnrichmentOutcome;
  at: string;
  localSpeciesId?: string;
  externalSpeciesId?: number;
  /** Sanitized adapter/repository error code. */
  code?: string;
  httpStatus?: number;
  /** Fixed safe action code, e.g. "none", "checkCredential", "selectMatch". */
  nextAction: string;
}

export type EnrichmentDiagnostics = (event: EnrichmentDiagnosticEvent) => void;

/** Service-level request gates: NO provider I/O happened for these codes. */
export type EnrichmentGateCode = "disabled" | "unconfigured" | "blocked" | "offline";

const GATE_MESSAGES: Record<EnrichmentGateCode, string> = {
  disabled: "Enrichment is off — turn it on in Settings to load Perenual content.",
  unconfigured: "Add your Perenual credential in Settings before using enrichment.",
  blocked:
    "External access is blocked — reconnect in Settings or try again to restore it.",
  offline: "The device is offline — cached Perenual content stays available.",
};

export class EnrichmentGateError extends Error {
  readonly code: EnrichmentGateCode;

  constructor(code: EnrichmentGateCode) {
    super(GATE_MESSAGES[code]);
    this.name = "EnrichmentGateError";
    this.code = code;
  }
}

/** Safe next-action code per sanitized adapter code (contract §nextAction). */
const NEXT_ACTION_BY_CODE: Record<PerenualErrorCode, string> = {
  unconfigured: "checkCredential",
  invalidCredential: "checkCredential",
  forbidden: "checkCredential",
  quota: "retryLater",
  badRequest: "retryLater",
  notFound: "retryLater",
  timeout: "retryLater",
  network: "checkConnection",
  service: "retryLater",
  invalidResponse: "retryLater",
};

function sanitizedCode(error: unknown): string | undefined {
  return error instanceof PerenualError ? error.code : undefined;
}

function sanitizedStatus(error: unknown): number | undefined {
  return error instanceof PerenualError ? error.status : undefined;
}

/* ------------------------------------------------------------------ */
/* public service surface (US1 subset of the contract operations)       */
/* ------------------------------------------------------------------ */

export interface EnrichmentService {
  /**
   * Validates the entered credential, then stores it enabled and connected.
   * Never stores a credential that failed validation; a failed replacement
   * leaves the previous configuration untouched. Throws the sanitized
   * `PerenualError` for the visible specific failure.
   */
  connectPerenual(credential: string): Promise<void>;
  /** Turns enrichment off while keeping credential, status, and caches. */
  disablePerenual(): Promise<void>;
  /** Clears key, enabled flag, and connection status; preserves caches. */
  removePerenualCredential(): Promise<void>;
  /**
   * Persisted botanical match resolution (data-model.md §2): a persisted
   * match/candidates/no-match record is returned without a new lookup; only
   * `options.retry` reopens a resolved lookup, and only a connection gate
   * pass lets the provider search happen.
   */
  resolvePerenualMatch(
    localSpeciesId: string,
    options?: { retry?: boolean },
  ): Promise<PerenualMatch>;
  /**
   * Confirms one PERSISTED candidate (data-model.md §2): `matchedBy: user`,
   * candidates cleared, prior Perenual snapshot invalidated transactionally.
   */
  selectPerenualMatch(localSpeciesId: string, externalId: number): Promise<void>;
  /**
   * Cache-first snapshot retrieval (contract §Cache-first snapshot sequence):
   * a source-specific, identity-checked cache hit is returned ungated; an
   * unresolved match is resolved first; `needsSelection`/`none` return null
   * with no request; otherwise a gate-checked, validated details+guides
   * retrieval commits exactly one snapshot put (never touching plants).
   */
  ensurePerenualSnapshot(localSpeciesId: string): Promise<CareInfoRow | null>;
  /**
   * Explicit content-only refresh (US2/T028, contract §Cache-first snapshot
   * sequence step 5): bypasses the cache, clears a persisted block BEFORE
   * attempting, validates details+all-guide pages, then commits ONE atomic
   * replacement — or, on ANY failure, throws the sanitized error while the
   * previous snapshot and its original attribution survive untouched. Match
   * retry is a separate explicit action (resolvePerenualMatch); no plant is
   * ever updated and no automatic retry happens.
   */
  refreshPerenualSnapshot(localSpeciesId: string): Promise<CareInfoRow>;
  /**
   * First-page external search (US3/T034): connection-gated, first provider
   * page only, annotated with likely local duplicates (retained ID first,
   * then normalized botanical identity). Emits ONE sanitized event per
   * underlying search; the query text itself never leaves the boundary.
   */
  searchExternalSpecies(query: string): Promise<ExternalSearchResult[]>;
  /**
   * External preview (US3/T035): validated species details + all guide
   * pages for ONE external id (empty guides valid) with the starting-plan
   * proposal (exact provider interval or labeled generic 14). Valid details
   * are REQUIRED; one sanitized preview event per underlying preview.
   */
  previewExternalSpecies(externalId: number): Promise<ExternalSpeciesDraft>;
  /**
   * Transactional external-only add (US3/T036): species + new plant +
   * optional preview snapshot in one repository transaction; never updates
   * an existing plant. One sanitized addExternalPlant event on commit or
   * rollback.
   */
  addExternalPlant(confirmed: ConfirmedExternalPlant): Promise<PlantRow>;
}

/** External search result with a likely-duplicate annotation (T034). */
export interface ExternalSearchResult extends ExternalSpeciesSummary {
  /** Local species id when this provider species is a likely duplicate. */
  duplicateOfLocalSpeciesId?: string;
}

/** Starting-plan proposal (data-model §4). */
export type ExternalSpeciesProposal = StartingPlanProposal;

/**
 * External preview draft (contract §External discovery and addition): the
 * validated external identity, details, guides, source/retrieval metadata,
 * and the editable starting-plan proposal.
 */
export interface ExternalSpeciesDraft {
  summary: ExternalSpeciesSummary;
  details: PerenualSpeciesDetails;
  careGuides: CareGuideSection[];
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
  proposal: ExternalSpeciesProposal;
}

/**
 * User-confirmed external add (contract): the previewed draft plus the
 * local-only optional plant name/location and the final confirmed watering
 * interval. `snapshot` may explicitly be `null` (no cacheable preview) or a
 * caller-supplied validated snapshot; by default the draft builds one.
 */
export interface ConfirmedExternalPlant {
  draft: ExternalSpeciesDraft;
  displayName?: string;
  location?: string;
  confirmedWateringIntervalDays: number;
  snapshot?: CareInfoRow | null;
}

/** Shared module-level sink for ops outside the service instance (T039/T040). */
let moduleDiagnostics: EnrichmentDiagnostics = (event) => {
  console.info(`[enrichment] ${event.operation} ${event.outcome} → ${event.nextAction}`);
};

/** Re-points the module-level diagnostics sink (tests collect via this). */
export function setEnrichmentDiagnostics(
  diagnostics: EnrichmentDiagnostics | undefined,
): void {
  moduleDiagnostics = diagnostics ?? moduleDefaultSink();
}

function moduleDefaultSink(): EnrichmentDiagnostics {
  return (event) => {
    console.info(`[enrichment] ${event.operation} ${event.outcome} → ${event.nextAction}`);
  };
}

/** One sanitized terminal diagnostic event from outside the service. */
export function emitEnrichmentDiagnostics(event: EnrichmentDiagnosticEvent): void {
  moduleDiagnostics(event);
}

export interface EnrichmentServiceDeps {
  client: PerenualClient;
  /** Environment seams (injectable for deterministic tests). */
  online?: () => boolean;
  now?: () => string;
  diagnostics?: EnrichmentDiagnostics;
}

export function createEnrichmentService(deps: EnrichmentServiceDeps): EnrichmentService {
  const online = deps.online ?? (() => window.navigator.onLine);
  const now = deps.now ?? ((): string => new Date().toISOString());
  const diagnostics = deps.diagnostics ?? ((): void => undefined);

  function emit(
    operation: EnrichmentOperation,
    outcome: EnrichmentOutcome,
    extra?: Partial<Pick<
      EnrichmentDiagnosticEvent,
      "code" | "httpStatus" | "localSpeciesId" | "externalSpeciesId" | "nextAction"
    >>,
  ): void {
    diagnostics({
      operation,
      outcome,
      at: now(),
      nextAction: "none",
      ...extra,
    });
  }

  /** Safe next action for a failed provider call against a local species. */
  function emitProviderFailure(
    operation: EnrichmentOperation,
    localSpeciesId: string | undefined,
    error: unknown,
    externalSpeciesId?: number,
  ): void {
    const code = sanitizedCode(error);
    emit(operation, "failure", {
      ...(localSpeciesId !== undefined ? { localSpeciesId } : {}),
      ...(externalSpeciesId !== undefined ? { externalSpeciesId } : {}),
      ...(code !== undefined ? { code } : {}),
      ...(sanitizedStatus(error) !== undefined
        ? { httpStatus: sanitizedStatus(error) }
        : {}),
      nextAction:
        code !== undefined && code in NEXT_ACTION_BY_CODE
          ? NEXT_ACTION_BY_CODE[code as PerenualErrorCode]
          : "checkConnection",
    });
  }

  /**
   * Concurrent callers (StrictMode double effects, repeated views) share one
   * in-flight operation per contract key: `match:<localSpeciesId>` and
   * `snapshot:<localSpeciesId>`. The shared caller also shares its terminal
   * event — never one event per caller.
   */
  const inFlight = new Map<string, Promise<unknown>>();

  function singleFlight<T>(key: string, run: () => Promise<T>): Promise<T> {
    const existing = inFlight.get(key) as Promise<T> | undefined;
    if (existing !== undefined) return existing;
    const promise = run();
    inFlight.set(key, promise);
    const clear = (): void => {
      if (inFlight.get(key) === promise) {
        inFlight.delete(key);
      }
    };
    promise.then(clear, clear);
    return promise;
  }

  async function loadSpecies(localSpeciesId: string): Promise<SpeciesRow> {
    const species = await speciesRepository.get(localSpeciesId);
    if (species === undefined) {
      throw new Error(`No local species ${localSpeciesId}`);
    }
    return species;
  }

  /**
   * FR-004 / US2 — no provider request while enrichment is disabled,
   * keyless, blocked by a persisted invalid/forbidden/quota outcome, or
   * known offline. A gate rejection performs NO I/O and emits no event.
   * CACHE READS ARE NEVER GATED (they never reach this function).
   */
  async function requireConnection(): Promise<void> {
    const settings = await settingsRepository.get();
    if (settings.enrichmentEnabled !== true) {
      throw new EnrichmentGateError("disabled");
    }
    const credential = settings.enrichmentApiKey;
    if (typeof credential !== "string" || credential.length === 0) {
      throw new EnrichmentGateError("unconfigured");
    }
    if (
      settings.enrichmentStatus === "invalid" ||
      settings.enrichmentStatus === "forbidden" ||
      settings.enrichmentStatus === "quota"
    ) {
      throw new EnrichmentGateError("blocked");
    }
    if (!online()) {
      throw new EnrichmentGateError("offline");
    }
  }

  /**
   * US2 persistent global blocks (data-model.md §1): invalid, forbidden, and
   * quota adapter outcomes persist the latest blocking outcome with its
   * timestamp; every other failure code (timeout, network, service,
   * invalidResponse, …) never blocks and needs no reconnect. The write is
   * part of the same underlying operation — the single terminal event for
   * the operation stays the one provider-failure event.
   */
  async function persistBlock(error: unknown): Promise<void> {
    if (!(error instanceof PerenualError)) return;
    const status: EnrichmentStatus | undefined =
      error.code === "invalidCredential"
        ? "invalid"
        : error.code === "forbidden"
          ? "forbidden"
          : error.code === "quota"
            ? "quota"
            : undefined;
    if (status === undefined) return;
    try {
      await settingsRepository.update({
        enrichmentStatus: status,
        enrichmentStatusAt: now(),
      });
    } catch (blockWriteError: unknown) {
      // Best-effort block persistence: the original provider failure is the
      // surfaced outcome; a failed block write never hides it (constitution V
      // observable failures — fixed-safe label, no dynamic values).
      void blockWriteError;
      console.warn(
        "[enrichment] enrichment-block persistence failed; the visible outcome is unaffected",
      );
    }
  }

  async function resolveFresh(species: SpeciesRow): Promise<PerenualMatch> {
    await requireConnection();
    const settings = await settingsRepository.get();
    let results;
    try {
      // Only the botanical name leaves the device (FR-005).
      const page = await deps.client.searchSpecies(
        settings.enrichmentApiKey ?? "",
        species.botanicalName,
      );
      results = page.results;
    } catch (error: unknown) {
      await persistBlock(error);
      emitProviderFailure("match", species.id, error);
      throw error;
    }
    const outcome = resolveBotanicalMatch(species.botanicalName, results);
    const checkedAt = now();
    const match: PerenualMatch =
      outcome.state === "matched"
        ? {
            state: "matched",
            selectedId: outcome.selectedId,
            candidates: [],
            matchedBy: "botanical",
            checkedAt,
          }
        : outcome.state === "needsSelection"
          ? { state: "needsSelection", candidates: outcome.candidates, checkedAt }
          : { state: "none", candidates: [], checkedAt };
    try {
      await replaceSpeciesMatch(species.id, match);
    } catch (error: unknown) {
      void error;
      emit("match", "failure", {
        localSpeciesId: species.id,
        code: "storage",
        nextAction: "checkStorage",
      });
      throw error;
    }
    emit("match", outcome.state === "matched" ? "success" : outcome.state, {
      localSpeciesId: species.id,
      ...(match.state === "matched" ? { externalSpeciesId: match.selectedId } : {}),
      nextAction: match.state === "needsSelection" ? "selectMatch" : "none",
    });
    return match;
  }

  /** Builds the external-only species row (data-model §2). */
  function externalSpeciesRow(
    confirmed: ConfirmedExternalPlant,
    speciesLocalId: string,
    checkedAt: string,
  ): SpeciesRow {
    const summary = confirmed.draft.summary;
    // The baseline's origin follows the confirmed value's provenance: a
    // provider-supplied confirmed interval keeps the proposal's origin; an
    // edited value is an honest "generic"-labeled starting plan.
    const confirmedMatchesProposal =
      confirmed.confirmedWateringIntervalDays ===
      confirmed.draft.proposal.wateringIntervalDays;
    return {
      id: speciesLocalId,
      commonName: summary.commonName,
      botanicalName: summary.scientificNames[0] ?? summary.commonName,
      aliases: [...summary.otherNames],
      careBaseline: { wateringIntervalDays: confirmed.confirmedWateringIntervalDays },
      sourceNote: "Species content supplied by Perenual (perenual.com).",
      catalogOrigin: "perenual",
      baselineOrigin: confirmedMatchesProposal
        ? confirmed.draft.proposal.origin
        : "generic",
      perenual: {
        state: "matched",
        selectedId: summary.id,
        candidates: [],
        matchedBy: "external",
        checkedAt,
      },
    };
  }

  /** Builds the new plant row with the watering-only confirmed plan (§4). */
  function externalPlantRow(
    confirmed: ConfirmedExternalPlant,
    speciesLocalId: string,
  ): PlantRow {
    const addedAt = todayISO();
    const displayName =
      confirmed.displayName !== undefined
        ? confirmed.displayName.trim().slice(0, 60)
        : "";
    const location =
      confirmed.location !== undefined
        ? confirmed.location.trim().slice(0, 60)
        : "";
    return {
      id: newId(),
      speciesId: speciesLocalId,
      ...(displayName.length > 0 ? { displayName } : {}),
      ...(location.length > 0 ? { location } : {}),
      addedAt,
      activities: createCarePlan(
        {
          speciesId: speciesLocalId,
          wateringIntervalDays: confirmed.confirmedWateringIntervalDays,
          humidityCare: "none",
        },
        [],
        addedAt,
      ),
    };
  }

  /** Builds the optional preview snapshot for the confirmed draft. */
  function externalSnapshotRow(
    confirmed: ConfirmedExternalPlant,
    speciesLocalId: string,
  ): CareInfoRow {
    return {
      id: `${speciesLocalId}::perenual`,
      speciesId: speciesLocalId,
      sourceId: "perenual",
      sourceName: "Perenual",
      sourceUrl: "https://www.perenual.com/",
      fetchedAt: confirmed.draft.fetchedAt,
      externalSpeciesId: confirmed.draft.summary.id,
      payload: {
        tips: [],
        speciesDetails: confirmed.draft.details,
        careGuides: confirmed.draft.careGuides,
      },
    };
  }

  /**
   * One logical provider retrieval for a confirmed identity: details first,
   * then every declared guide page, both validated by the adapter, then
   * exactly ONE atomic cache put (data-model.md §3 Cache consistency). Empty
   * guides are a valid snapshot; a failure writes nothing (last good
   * snapshot and its original attribution always survive). `operation`
   * labels the terminal event: cache-first ensure vs explicit refresh.
   */
  async function retrieveSnapshot(
    species: SpeciesRow,
    externalId: number,
    operation: "ensureSnapshot" | "refreshSnapshot",
  ): Promise<CareInfoRow> {
    await requireConnection();
    const settings = await settingsRepository.get();
    const credential = settings.enrichmentApiKey ?? "";
    try {
      const details = await deps.client.getSpeciesDetails(credential, externalId);
      const guides = await deps.client.getCareGuides(credential, externalId);
      const row: CareInfoRow = {
        id: `${species.id}::perenual`,
        speciesId: species.id,
        sourceId: "perenual",
        sourceName: "Perenual",
        sourceUrl: "https://www.perenual.com/",
        fetchedAt: now(),
        externalSpeciesId: externalId,
        payload: { tips: [], speciesDetails: details, careGuides: guides },
      };
      // Identity-straddle guard (review MINOR 1): a retryMatch + candidate
      // selection can race an in-flight OLD-identity retrieval. The write
      // commits only while the requested identity is STILL the species'
      // currently persisted confirmed match; a straddle is benign — the
      // retrieval result is still returned for the caller's read but is
      // NEVER cached under the wrong identity, and no failure diagnostic is
      // emitted. One read + one compare, immediately before the put.
      const persisted = await speciesRepository.get(species.id);
      const confirmedId =
        persisted?.perenual?.state === "matched"
          ? persisted.perenual.selectedId
          : undefined;
      if (confirmedId === externalId) {
        await careInfoRepository.upsert(row);
      }
      emit(operation, "success", {
        localSpeciesId: species.id,
        externalSpeciesId: externalId,
        nextAction: "none",
      });
      return row;
    } catch (error: unknown) {
      await persistBlock(error);
      if (error instanceof PerenualError) {
        emitProviderFailure(operation, species.id, error, externalId);
      } else {
        emit(operation, "failure", {
          localSpeciesId: species.id,
          externalSpeciesId: externalId,
          code: "storage",
          nextAction: "checkStorage",
        });
      }
      throw error;
    }
  }

  async function ensureSnapshotFor(
    species: SpeciesRow,
    externalId: number,
  ): Promise<CareInfoRow | null> {
    // Cache-first, ungated, identity-checked read (data-model.md §3).
    const cached = await careInfoRepository.perenualSnapshot(species.id, externalId);
    if (cached !== undefined) return cached;
    return singleFlight(`snapshot:${species.id}`, () =>
      retrieveSnapshot(species, externalId, "ensureSnapshot"),
    );
  }

  return {
    async connectPerenual(credential: string): Promise<void> {
      // The entered value is kept verbatim (no trimming); an empty value is
      // rejected before any request. Validation happens BEFORE any save so a
      // failed first connect and a failed replacement both leave the previous
      // configuration untouched (data-model.md §1).
      try {
        await deps.client.validateCredential(credential);
      } catch (error: unknown) {
        const code = sanitizedCode(error);
        emit("connect", "failure", {
          ...(code !== undefined ? { code } : {}),
          ...(sanitizedStatus(error) !== undefined
            ? { httpStatus: sanitizedStatus(error) }
            : {}),
          nextAction:
            code !== undefined && code in NEXT_ACTION_BY_CODE
              ? NEXT_ACTION_BY_CODE[code as PerenualErrorCode]
              : "checkCredential",
        });
        throw error; // visible specific failure: the sanitized safe message
      }
      try {
        await settingsRepository.update({
          enrichmentApiKey: credential,
          enrichmentEnabled: true,
          enrichmentStatus: "connected",
          enrichmentStatusAt: now(),
        });
      } catch (error: unknown) {
        void error;
        emit("connect", "failure", { code: "storage", nextAction: "checkStorage" });
        throw error;
      }
      emit("connect", "success", { nextAction: "none" });
    },

    async disablePerenual(): Promise<void> {
      // Disable changes only `enrichmentEnabled`; the credential, connection
      // status, and all cached content are preserved (FR-019).
      try {
        await settingsRepository.update({ enrichmentEnabled: false });
      } catch (error: unknown) {
        void error;
        emit("disable", "failure", { code: "storage", nextAction: "checkStorage" });
        throw error;
      }
      emit("disable", "success", { nextAction: "none" });
    },

    async removePerenualCredential(): Promise<void> {
      // Independent removal: clears key, enabled, and connection status while
      // preserving every cache row. No careInfo/species mutation happens.
      try {
        await settingsRepository.update({
          enrichmentApiKey: undefined,
          enrichmentEnabled: false,
          enrichmentStatus: undefined,
          enrichmentStatusAt: undefined,
        });
      } catch (error: unknown) {
        void error;
        emit("removeCredential", "failure", { code: "storage", nextAction: "checkStorage" });
        throw error;
      }
      emit("removeCredential", "success", { nextAction: "none" });
    },

    async resolvePerenualMatch(
      localSpeciesId: string,
      options?: { retry?: boolean },
    ): Promise<PerenualMatch> {
      const species = await loadSpecies(localSpeciesId);
      if (species.perenual !== undefined && options?.retry !== true) {
        // Persisted match/candidates/no-match: repeated views never repeat
        // the lookup, no provider I/O, no event (US1 quota protection).
        return species.perenual;
      }
      // Fresh resolution shares the contract's `match:<localSpeciesId>`
      // single-flight key with ensure's internal resolution (contract
      // §Cache-first snapshot sequence step 6): concurrent direct callers
      // (StrictMode re-mounts, double retry clicks) share one provider
      // search and one terminal event instead of duplicating I/O.
      return singleFlight(`match:${localSpeciesId}`, () => resolveFresh(species));
    },

    async selectPerenualMatch(
      localSpeciesId: string,
      externalId: number,
    ): Promise<void> {
      const species = await loadSpecies(localSpeciesId);
      const persisted = species.perenual;
      if (persisted === undefined || persisted.state !== "needsSelection") {
        throw new Error(
          "This plant has no pending Perenual candidates to select from.",
        );
      }
      // Candidate selection is ONLY allowed from the persisted candidates.
      if (!persisted.candidates.some((candidate) => candidate.id === externalId)) {
        throw new Error("Only a listed Perenual candidate can be selected.");
      }
      try {
        await replaceSpeciesMatch(localSpeciesId, {
          state: "matched",
          selectedId: externalId,
          candidates: [],
          matchedBy: "user",
          checkedAt: now(),
        });
      } catch (error: unknown) {
        void error;
        emit("selectMatch", "failure", {
          localSpeciesId,
          externalSpeciesId: externalId,
          code: "storage",
          nextAction: "checkStorage",
        });
        throw error;
      }
      emit("selectMatch", "success", {
        localSpeciesId,
        externalSpeciesId: externalId,
        nextAction: "none",
      });
    },

    async searchExternalSpecies(query: string): Promise<ExternalSearchResult[]> {
      await requireConnection();
      const settings = await settingsRepository.get();
      // Duplicate detection runs over ALL local species rows (bundled and
      // external-only) — retained provider id first, then botanical identity.
      const locals = (await speciesRepository.all()).map((row) => ({
        id: row.id,
        botanicalName: row.botanicalName,
        perenualId:
          row.perenual?.state === "matched"
            ? row.perenual.selectedId
            : undefined,
      }));
      try {
        // Only the search term leaves the device (FR-005); page 1 only, no
        // personal plant data in the request or the diagnostics.
        const page = await deps.client.searchSpecies(
          settings.enrichmentApiKey ?? "",
          query,
        );
        const results: ExternalSearchResult[] = page.results.map((summary) => {
          const duplicateOfLocalSpeciesId =
            findExternalDuplicate(summary, locals);
          return duplicateOfLocalSpeciesId === null
            ? { ...summary }
            : { ...summary, duplicateOfLocalSpeciesId };
        });
        emit("search", "success", { nextAction: "none" });
        return results;
      } catch (error: unknown) {
        await persistBlock(error);
        emitProviderFailure("search", undefined, error);
        throw error;
      }
    },

    async previewExternalSpecies(externalId: number): Promise<ExternalSpeciesDraft> {
      await requireConnection();
      const settings = await settingsRepository.get();
      const credential = settings.enrichmentApiKey ?? "";
      try {
        // Valid details are REQUIRED; an empty guide array is acceptable.
        const details = await deps.client.getSpeciesDetails(credential, externalId);
        const careGuides = await deps.client.getCareGuides(credential, externalId);
        const draft: ExternalSpeciesDraft = {
          summary: {
            id: externalId,
            commonName: details.commonName,
            scientificNames: details.scientificNames,
            otherNames: [],
          },
          details,
          careGuides,
          sourceName: "Perenual",
          sourceUrl: "https://www.perenual.com/",
          fetchedAt: now(),
          proposal: proposalForDetails(details, careGuides),
        };
        emit("preview", "success", {
          externalSpeciesId: externalId,
          nextAction: "none",
        });
        return draft;
      } catch (error: unknown) {
        await persistBlock(error);
        emitProviderFailure("preview", undefined, error, externalId);
        throw error;
      }
    },

    async addExternalPlant(confirmed: ConfirmedExternalPlant): Promise<PlantRow> {
      const externalId = confirmed.draft.summary.id;
      const speciesLocalId = `perenual:${externalId}`;
      // The confirmed watering interval is explicit and bound to 1–120 (§4);
      // a rejected confirmation mutates nothing and stays eventless.
      if (
        !Number.isInteger(confirmed.confirmedWateringIntervalDays) ||
        confirmed.confirmedWateringIntervalDays < 1 ||
        confirmed.confirmedWateringIntervalDays > 120
      ) {
        throw new Error(
          "The confirmed watering interval must be a whole number from 1 to 120 days.",
        );
      }
      const snapshot =
        confirmed.snapshot === undefined
          ? externalSnapshotRow(confirmed, speciesLocalId)
          : confirmed.snapshot;
      const speciesRow = externalSpeciesRow(confirmed, speciesLocalId, now());
      const plantRow = externalPlantRow(confirmed, speciesLocalId);
      try {
        await addExternalSpeciesWithPlant({
          species: speciesRow,
          plant: plantRow,
          snapshot,
        });
        emit("addExternalPlant", "success", {
          localSpeciesId: speciesLocalId,
          externalSpeciesId: externalId,
          nextAction: "none",
        });
        return plantRow;
      } catch (error: unknown) {
        void error;
        emit("addExternalPlant", "failure", {
          localSpeciesId: speciesLocalId,
          externalSpeciesId: externalId,
          code: "storage",
          nextAction: "checkStorage",
        });
        throw error;
      }
    },

    async ensurePerenualSnapshot(localSpeciesId: string): Promise<CareInfoRow | null> {
      const species = await loadSpecies(localSpeciesId);
      const match = species.perenual;
      if (match === undefined) {
        // Resolution is the underlying provider operation here; concurrent
        // ensure calls share one in-flight lookup (contract single-flight).
        const resolved = await singleFlight(`match:${localSpeciesId}`, () =>
          resolveFresh(species),
        );
        if (
          resolved.state !== "matched" ||
          typeof resolved.selectedId !== "number"
        ) {
          return null;
        }
        return ensureSnapshotFor(species, resolved.selectedId);
      }
      if (
        match.state !== "matched" ||
        typeof match.selectedId !== "number"
      ) {
        // needsSelection and none return no snapshot and no content request;
        // explicit selection/retry are the only ways forward.
        return null;
      }
      return ensureSnapshotFor(species, match.selectedId);
    },

    async refreshPerenualSnapshot(localSpeciesId: string): Promise<CareInfoRow> {
      const species = await loadSpecies(localSpeciesId);
      const persistedMatch = species.perenual;
      const externalId =
        persistedMatch?.state === "matched"
          ? persistedMatch.selectedId
          : undefined;
      if (typeof externalId !== "number") {
        throw new Error(
          "This plant has no confirmed Perenual match to refresh.",
        );
      }
      // An explicit refresh/retry clears a persisted block BEFORE attempting
      // again (data-model.md §1). This persistent mutation shares the
      // refresh's single terminal event; a failed clear simply leaves the
      // gate to report "blocked".
      const before = await settingsRepository.get();
      const wasBlocked =
        before.enrichmentStatus === "invalid" ||
        before.enrichmentStatus === "forbidden" ||
        before.enrichmentStatus === "quota";
      if (wasBlocked) {
        try {
          await settingsRepository.update({
            enrichmentStatus: undefined,
            enrichmentStatusAt: undefined,
          });
        } catch (clearError: unknown) {
          // Best-effort: the gate below reports whatever remains. The visible
          // outcome of the explicit action is never silently lost (fixed-safe
          // label, no dynamic values).
          void clearError;
          console.warn(
            "[enrichment] reconnection write failed; blocking continues",
          );
        }
      }
      // Content-only, cache-bypassing retrieval under the shared
      // `snapshot:<id>` single-flight key (concurrent ensure/refresh callers
      // share one retrieval and its one terminal event).
      const row = await singleFlight(`snapshot:${localSpeciesId}`, () =>
        retrieveSnapshot(species, externalId, "refreshSnapshot"),
      );
      if (wasBlocked) {
        // A successful refresh after a cleared block IS the latest
        // connection outcome (data-model.md §1).
        try {
          await settingsRepository.update({
            enrichmentStatus: "connected",
            enrichmentStatusAt: now(),
          });
        } catch (reconnectError: unknown) {
          // The content is cached; the status text is cosmetic (fixed-safe
          // label, no dynamic values).
          void reconnectError;
          console.warn(
            "[enrichment] connected-status write failed; the refreshed content is cached",
          );
        }
      }
      return row;
    },
  };
}

/* ------------------------------------------------------------------ */
/* T040 — manual addition of a missing recurring activity (US3)         */
/* ------------------------------------------------------------------ */

/** PlantActivity types that may be ADDED manually; watering always exists. */
const MANUAL_ACTIVITY_TYPES: readonly ActivityType[] = [
  "fertilizing",
  "repotting",
  "humidity",
];

/**
 * Adds ONE user-selected missing activity with an explicit interval
 * (US3/T040, quickstart §4.7): anchored at the current date through the
 * existing scheduling rule, narrow plants update, every existing activity
 * and all history preserved, nothing added by default. A rejected input
 * (invalid interval, duplicate type, non-addable type) mutates nothing and
 * stays eventless; a failed write emits ONE sanitized addActivity failure
 * event with safe species identity and no plant personal data.
 */
export async function addManualActivity(
  input: {
    plant: PlantRow;
    type: ActivityType;
    intervalDays: number;
  },
  options: { diagnostics?: EnrichmentDiagnostics; today?: ISODate } = {},
): Promise<PlantRow> {
  const emitEvent = options.diagnostics ?? moduleDiagnostics;
  if (!MANUAL_ACTIVITY_TYPES.includes(input.type)) {
    throw new Error(`A "${input.type}" activity cannot be added manually.`);
  }
  // Activity-specific bounds (007 UX-05): repotting keeps the catalog's
  // 180–730 baseline in range instead of a universal 365-day cap.
  const maxDays = MAX_INTERVAL_DAYS[input.type];
  if (
    !Number.isInteger(input.intervalDays) ||
    input.intervalDays < 1 ||
    input.intervalDays > maxDays
  ) {
    throw new Error(
      `The interval must be a whole number of days from 1 to ${maxDays}.`,
    );
  }
  if (input.plant.activities.some((activity) => activity.type === input.type)) {
    throw new Error(
      `This plant already has a ${input.type} activity — adjust it instead.`,
    );
  }
  const today = options.today ?? todayISO();
  const anchored = adjustActivity(
    {
      type: input.type,
      intervalDays: input.intervalDays,
      lastCompletedAt: null,
      nextDueAt: today,
    },
    input.intervalDays,
    today,
  );
  const activities = [...input.plant.activities, anchored];
  try {
    await plantsRepository.update(input.plant.id, { activities });
    emitEvent({
      operation: "addActivity",
      outcome: "success",
      at: new Date().toISOString(),
      localSpeciesId: input.plant.speciesId ?? undefined,
      nextAction: "none",
    });
    return { ...input.plant, activities };
  } catch (error: unknown) {
    void error;
    emitEvent({
      operation: "addActivity",
      outcome: "failure",
      at: new Date().toISOString(),
      localSpeciesId: input.plant.speciesId ?? undefined,
      code: "storage",
      nextAction: "checkStorage",
    });
    throw error;
  }
}

let productionService: EnrichmentService | undefined;

/**
 * Lazily built production instance: one injected global fetch, the real
 * clock/online flag, and a console sink for the already-sanitized events.
 */
export function defaultEnrichmentService(): EnrichmentService {
  if (productionService === undefined) {
    productionService = createEnrichmentService({
      client: createPerenualClient({
        fetch: (url: string, init?: RequestInit) => fetch(url, init),
      }),
      online: () => window.navigator.onLine,
      diagnostics: (event) => {
        // The event is sanitized by construction (no credential, URL, body, or
        // plant data); only its safe fields reach the console.
        console.info(
          `[enrichment] ${event.operation} ${event.outcome} → ${event.nextAction}`,
        );
      },
    });
  }
  return productionService;
}
