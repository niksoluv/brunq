import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  careInfoRepository,
  plantsRepository,
  settingsRepository,
  type CareInfoRow,
  type CareGuideSection,
  type PerenualSpeciesDetails,
  type PlantRow,
  type SpeciesRow,
} from "../../data/repositories";
import {
  defaultEnrichmentService,
  EnrichmentGateError,
  getCareInfo,
  type EnrichmentService,
} from "../../services/enrichment";
import { careGuideWateringIntervalDays } from "../../services/perenual-mapping";
import { PerenualError } from "../../services/perenual";
import { adjustActivity } from "../../domain/schedule";
import { SpeciesMatchPicker } from "./SpeciesMatchPicker";
import { Banner, Button, Card, EmptyState, Stack, Typography } from "../../design";

/**
 * Care information & tips with per-source attribution (003 US1, FR-006..012).
 * The bundled section and the Perenual section are rendered as SEPARATE
 * sections fed by source-specific reads — never a newest-across-sources
 * selection (data-model.md §3 Cache consistency). Provider content is plain
 * text; failures surface as specific visible states without raw logging, and
 * cached content stays readable with its original retrieval time.
 */

/** Visible safe message for a thrown sanitized/gate error, nothing raw. */
function safeExternalProblem(error: unknown): string {
  if (error instanceof PerenualError || error instanceof EnrichmentGateError) {
    return error.message;
  }
  return "Perenual content could not be loaded right now.";
}

/** Display label for a provider section type ("watering" → "Watering"). */
function sectionLabel(type: string): string {
  const trimmed = type.trim();
  if (trimmed.length === 0) return "Care";
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function isWateringSection(section: CareGuideSection): boolean {
  return section.type.trim().toLowerCase() === "watering";
}

/** One provider section, rendered as its own heading + prose block so long
 *  guide text stays readable instead of being squeezed into a field grid. */
function GuideSection(props: {
  label: string;
  description: string;
}): React.ReactElement {
  return (
    <div style={{ display: "grid", gap: 4, width: "100%" }}>
      <Typography variant="cardTitle">{props.label}</Typography>
      <Typography>{props.description}</Typography>
    </div>
  );
}

/** Species identity and description shown above the guide sections. */
function SpeciesDetails(props: { details: PerenualSpeciesDetails }): React.ReactElement {
  const details = props.details;
  return (
    <Stack direction="column" gap={0.5}>
      <Typography variant="cardTitle">{details.commonName}</Typography>
      <Typography variant="muted">{details.scientificNames.join("; ")}</Typography>
      {details.description !== undefined ? (
        <Typography>{details.description}</Typography>
      ) : null}
    </Stack>
  );
}

/** Plain-text guide sections, one block each (CareGuideSection fields).
 *  Watering prose comes from the provider's care guide; when the guide has
 *  no watering section the species-details watering summary is shown in its
 *  place so watering guidance is never silently missing. */
function CareGuides(props: {
  guides: CareGuideSection[];
  fallbackWatering?: string;
}): React.ReactElement {
  const guides = props.guides;
  const hasWateringGuide = guides.some(isWateringSection);
  const fallback = props.fallbackWatering;
  const fallbackWatering =
    !hasWateringGuide && fallback !== undefined && fallback.trim().length > 0
      ? fallback
      : undefined;
  return (
    <Stack direction="column" gap={1.5}>
      <Typography variant="groupHeading">Care guide</Typography>
      {guides.length === 0 ? (
        // Specific empty state when the provider offers no guide (FR-012);
        // available details remain visible beside it.
        <>
          {fallbackWatering !== undefined ? (
            <GuideSection label="Watering" description={fallbackWatering} />
          ) : null}
          <Typography>Perenual has no care guide for this species.</Typography>
        </>
      ) : (
        <>
          {guides.map((section) => (
            <GuideSection
              key={section.id}
              label={sectionLabel(section.type)}
              description={section.description}
            />
          ))}
          {fallbackWatering !== undefined ? (
            <GuideSection label="Watering" description={fallbackWatering} />
          ) : null}
        </>
      )}
    </Stack>
  );
}

const GENERATED_WATER_LINE = /^Water roughly every \d+ days\.$/;

/**
 * The bundled "Water roughly every N days." sentence is generated from the
 * species baseline. If this plant's watering interval was adjusted, show the
 * plant's actual interval so the advice matches the visible schedule; curated
 * provider notes are shown untouched.
 */
function bundledWateringLine(
  payloadWatering: string | undefined,
  plant: PlantRow,
): string | undefined {
  if (payloadWatering === undefined) return undefined;
  if (!GENERATED_WATER_LINE.test(payloadWatering)) return payloadWatering;
  const watering = plant.activities.find((activity) => activity.type === "watering");
  return watering === undefined
    ? payloadWatering
    : `Water roughly every ${watering.intervalDays} days.`;
}

function SnapshotCard(props: { snapshot: CareInfoRow }): React.ReactElement {
  const snapshot = props.snapshot;
  const details = snapshot.payload.speciesDetails;
  return (
    <Card>
      <Stack direction="column" gap={2}>
        {details !== undefined ? <SpeciesDetails details={details} /> : null}
        <CareGuides
          guides={snapshot.payload.careGuides ?? []}
          fallbackWatering={details?.watering}
        />
        <Typography variant="attribution">
          Source: {snapshot.sourceName} · {snapshot.sourceUrl} · Fetched:{" "}
          {snapshot.fetchedAt}
        </Typography>
      </Stack>
    </Card>
  );
}

export function InfoSection(props: {
  plant: PlantRow;
  species?: SpeciesRow | null;
  /** Injectable service seam (defaults to the production singleton). */
  enrichment?: EnrichmentService;
}): React.ReactElement | null {
  const species = props.species;
  const useInfoFor = species?.id ?? null;
  const perenual = props.enrichment ?? defaultEnrichmentService();

  const settings = useLiveQuery(
    async () => settingsRepository.observe(),
    [],
    undefined,
  );

  /** Bundled cache read — kept separate from the Perenual read (§3).
   *  Resolved values map absent → null so "loading" (undefined) can never
   *  be mistaken for a missing row. */
  const bundled = useLiveQuery(
    async () =>
      useInfoFor === null
        ? null
        : (await careInfoRepository.bySpeciesAndSource(useInfoFor, "bundled")) ??
          null,
    [useInfoFor],
    undefined,
  );

  const match = species?.perenual;
  const selectedId =
    match?.state === "matched" && typeof match.selectedId === "number"
      ? match.selectedId
      : null;

  /** Identity-checked Perenual cache read — null means loaded-and-absent. */
  const snapshot = useLiveQuery(
    async () => {
      if (useInfoFor === null || selectedId === null) return null;
      const row = await careInfoRepository.perenualSnapshot(useInfoFor, selectedId);
      return row ?? null;
    },
    [useInfoFor, selectedId],
    undefined,
  );

  const [externalProblem, setExternalProblem] = useState<string | null>(null);
  const [bundledProblem, setBundledProblem] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [matchBusy, setMatchBusy] = useState(false);
  const [refreshBusy, setRefreshBusy] = useState(false);
  const [intervalBusy, setIntervalBusy] = useState(false);
  const [intervalProblem, setIntervalProblem] = useState<string | null>(null);
  const attempted = useRef<Set<string>>(new Set());

  /** A corrupt persisted record ("matched" without a usable id) is terminal. */
  const matchBroken =
    match?.state === "matched" && typeof match.selectedId !== "number";

  // Initial retrieval runs OUTSIDE the live query (a write may never run
  // inside one). Attempted keys keep failed retrievals terminal — views
  // never auto-retry provider work.
  useEffect(() => {
    if (species === undefined || species === null || useInfoFor === null) return;
    if (bundled === undefined) return; // bundled read still loading

    // Bundled advice is independent of enrichment state (FR-004/FR-019).
    if (bundled === null && !attempted.current.has(`${useInfoFor}:bundled`)) {
      attempted.current.add(`${useInfoFor}:bundled`);
      void getCareInfo(species).catch((error: unknown) => {
        void error; // terminal "no bundled tips" state renders below
        setBundledProblem("Care information could not be prepared on this device.");
      });
    }

    const enrichmentOn = settings?.enrichmentEnabled === true;
    if (!enrichmentOn) return;
    // Candidate/no-match states are driven by explicit user actions only;
    // an unresolved species MUST resolve through ensure (it may fetch).
    if (match !== undefined && match.state !== "matched") return;
    if (match?.state === "matched" && selectedId === null) return; // defensive
    if (selectedId !== null && snapshot === undefined) return; // identity read pending
    if (snapshot !== undefined && snapshot !== null) return; // cached: no request
    const key = `${useInfoFor}:${selectedId ?? "unresolved"}`;
    if (attempted.current.has(key)) return; // one attempt per view; retry is explicit
    attempted.current.add(key);
    void (async () => {
      try {
        await perenual.ensurePerenualSnapshot(useInfoFor);
        setExternalProblem(null);
      } catch (error: unknown) {
        setExternalProblem(safeExternalProblem(error));
      }
    })();
  }, [species, useInfoFor, bundled, snapshot, selectedId, settings, match, perenual]);

  if (useInfoFor === null) {
    return (
      <EmptyState
        message="No tips yet."
        detail="This plant is tracked without species knowledge, so there is no species advice to show."
      />
    );
  }

  const offline = !window.navigator.onLine;
  const enrichmentOn = settings?.enrichmentEnabled === true;

  const retryMatch = (): void => {
    // Only an explicit action repeats a resolved lookup (FR-010 semantics).
    setMatchBusy(true);
    void perenual
      .resolvePerenualMatch(useInfoFor, { retry: true })
      .then(() => {
        attempted.current.clear();
        setExternalProblem(null);
      })
      .catch((error: unknown) => setExternalProblem(safeExternalProblem(error)))
      .finally(() => setMatchBusy(false));
  };

  const pickCandidate = (externalId: number): void => {
    if (useInfoFor === null || selecting) return;
    setSelecting(true);
    void perenual
      .selectPerenualMatch(useInfoFor, externalId)
      .then(() => setExternalProblem(null))
      .catch((error: unknown) => setExternalProblem(safeExternalProblem(error)))
      .finally(() => setSelecting(false));
  };

  /** Content-only refresh for a confirmed identity (US2): bypasses the
   *  cache, clears a block, and atomically replaces or leaves last good. */
  const refreshContent = (): void => {
    if (useInfoFor === null || refreshBusy) return;
    setRefreshBusy(true);
    void perenual
      .refreshPerenualSnapshot(useInfoFor)
      .then(() => setExternalProblem(null))
      .catch((error: unknown) => setExternalProblem(safeExternalProblem(error)))
      .finally(() => setRefreshBusy(false));
  };

  /**
   * Explicit "use the guide's cadence" action. External content NEVER
   * changes this plant's schedule on its own (FR-018); the user applies the
   * suggestion deliberately, and only future occurrences are recomputed.
   */
  const applySuggestedInterval = (days: number): void => {
    const watering = props.plant.activities.find(
      (activity) => activity.type === "watering",
    );
    if (watering === undefined || intervalBusy) return;
    setIntervalBusy(true);
    setIntervalProblem(null);
    void plantsRepository
      .update(props.plant.id, {
        activities: props.plant.activities.map((activity) =>
          activity.type === "watering"
            ? adjustActivity(activity, days, props.plant.addedAt)
            : activity,
        ),
      })
      .catch(() =>
        setIntervalProblem("The watering interval could not be updated."),
      )
      .finally(() => setIntervalBusy(false));
  };

  /**
   * Explicit retry, dispatched by state: a confirmed identity retries the
   * CONTENT ONLY (no botanical re-lookup — US2); unresolved/matching states
   * retry the match itself (match retry stays separate per contract).
   */
  const tryAgain = (): void => {
    if (
      match === undefined ||
      match.state === "none" ||
      match.state === "needsSelection"
    ) {
      retryMatch();
      return;
    }
    refreshContent();
  };

  const actionButton = (
    label: string,
    onClick: () => void,
    busy: boolean,
    busyText: string,
  ): React.ReactElement => (
    <Stack direction="column" gap={0.5}>
      <Button onClick={onClick} disabled={busy || selecting} ariaLabel={label}>
        {label}
      </Button>
      {busy ? <Typography variant="muted">{busyText}</Typography> : null}
    </Stack>
  );

  const matchRetryButton = actionButton(
    "Try matching again",
    retryMatch,
    matchBusy,
    "Checking Perenual again…",
  );

  // A care-guide cadence different from the plant's watering interval is
  // offered as an explicit one-click suggestion, never applied automatically.
  const suggestedDays =
    snapshot !== null && snapshot !== undefined
      ? careGuideWateringIntervalDays(snapshot.payload.careGuides ?? [])
      : undefined;
  const currentWateringDays = props.plant.activities.find(
    (activity) => activity.type === "watering",
  )?.intervalDays;
  const showIntervalSuggestion =
    suggestedDays !== undefined &&
    currentWateringDays !== undefined &&
    suggestedDays !== currentWateringDays;

  let perenualState: React.ReactElement;
  if (matchBroken) {
    // Defensive terminal state for a corrupt persisted record ("matched"
    // without a usable selectedId): specific message + match retry.
    perenualState = (
      <Stack direction="column" gap={1}>
        <Card>
          <Typography>
            The stored Perenual match is unusable on this device — try
            matching again or check Settings.
          </Typography>
        </Card>
        {matchRetryButton}
      </Stack>
    );
  } else if (match?.state === "needsSelection") {
    // Ambiguity: candidates from the persisted record only; no content is
    // requested until a candidate is picked (FR-006).
    perenualState = (
      <Stack direction="column" gap={1}>
        <SpeciesMatchPicker
          speciesId={useInfoFor}
          candidates={match.candidates}
          busy={selecting}
          onSelect={pickCandidate}
        />
        {matchRetryButton}
      </Stack>
    );
  } else if (match?.state === "none") {
    perenualState = (
      <Stack direction="column" gap={1}>
        <Card>
          <Typography>
            Perenual has no external match for this species. Bundled advice
            below still applies.
          </Typography>
        </Card>
        {matchRetryButton}
      </Stack>
    );
  } else if (snapshot !== null && snapshot !== undefined) {
    // Cached content: readable offline/while disabled/blocked, original
    // timestamp, with an explicit content-only Refresh control (US2).
    perenualState = (
      <Stack direction="column" gap={1}>
        {actionButton(
          "Refresh content",
          refreshContent,
          refreshBusy,
          "Refreshing Perenual content…",
        )}
        {externalProblem !== null ? (
          <Banner kind="warning">{externalProblem}</Banner>
        ) : null}
        <SnapshotCard snapshot={snapshot} />
        {showIntervalSuggestion && suggestedDays !== undefined ? (
          <Card>
            <Stack direction="column" gap={1}>
              <Typography>
                Perenual's care guide suggests watering about every{" "}
                {suggestedDays} days.
              </Typography>
              {intervalProblem !== null ? (
                <Typography variant="muted">{intervalProblem}</Typography>
              ) : null}
              <Button
                disabled={intervalBusy}
                onClick={() => applySuggestedInterval(suggestedDays)}
              >
                {intervalBusy
                  ? "Updating…"
                  : `Use ${suggestedDays} days`}
              </Button>
            </Stack>
          </Card>
        ) : null}
      </Stack>
    );
  } else if (!enrichmentOn) {
    perenualState = (
      <Typography variant="muted">Perenual enrichment is off.</Typography>
    );
  } else if (selectedId !== null) {
    perenualState =
      snapshot === undefined || snapshot === null
        ? externalProblem !== null
          ? (
              <Stack direction="column" gap={1}>
                <Banner kind="warning">{externalProblem}</Banner>
                {actionButton(
                  "Try again",
                  tryAgain,
                  refreshBusy,
                  "Refreshing Perenual content…",
                )}
              </Stack>
            )
          : <Typography variant="muted">Loading Perenual details…</Typography>
        : <SnapshotCard snapshot={snapshot} />;
  } else if (externalProblem !== null) {
    // Unresolved match with a terminal failure (gate or provider): visible,
    // specific, bundled advice unaffected, and an explicit MATCH retry.
    perenualState = (
      <Stack direction="column" gap={1}>
        <Banner kind="warning">{externalProblem}</Banner>
        {matchRetryButton}
      </Stack>
    );
  } else {
    perenualState = (
      <Typography variant="muted">Looking for a Perenual match…</Typography>
    );
  }

  const waterText =
    bundled !== undefined && bundled !== null
      ? bundledWateringLine(bundled.payload.watering, props.plant)
      : undefined;

  return (
    <>
      <section aria-label="Care information">
        <Typography variant="groupHeading">Care information</Typography>
        {offline && bundled !== undefined ? (
          <Banner kind="warning">
            Offline — showing care information cached on{" "}
            {bundled?.fetchedAt ?? "this device"}.
          </Banner>
        ) : null}
        {bundled === undefined ? (
          <Typography variant="muted">Loading care information…</Typography>
        ) : bundledProblem !== null ? (
          <Typography variant="muted">{bundledProblem}</Typography>
        ) : bundled === null ? (
          <Typography variant="muted">No bundled tips available for this species.</Typography>
        ) : (
          <Card>
            <Stack direction="column" gap={0.5}>
              {waterText !== undefined ? (
                <Typography>
                  <strong>Water:</strong> {waterText}
                </Typography>
              ) : null}
              {bundled.payload.light !== undefined ? (
                <Typography>
                  <strong>Light:</strong> {bundled.payload.light}
                </Typography>
              ) : null}
              {bundled.payload.temperature !== undefined ? (
                <Typography>
                  <strong>Temperature:</strong> {bundled.payload.temperature}
                </Typography>
              ) : null}
              {bundled.payload.tips.length > 0 ? (
                <>
                  <Typography>
                    <strong>Tips</strong>
                  </Typography>
                  <ul style={{ margin: 0, paddingLeft: 20 }}>
                    {bundled.payload.tips.map((tip, index) => (
                      <li key={index}>{tip}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              <Typography variant="attribution">
                Source: {bundled.sourceName} · {bundled.sourceUrl} · Fetched:{" "}
                {bundled.fetchedAt}
              </Typography>
            </Stack>
          </Card>
        )}
      </section>
      <section aria-label="Perenual care information">
        <Typography variant="groupHeading">Perenual</Typography>
        {perenualState}
      </section>
    </>
  );
}
