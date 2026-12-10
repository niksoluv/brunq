import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  careInfoRepository,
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
import { PerenualError } from "../../services/perenual";
import { SpeciesMatchPicker } from "./SpeciesMatchPicker";
import { Banner, Card, EmptyState, Stack, Typography } from "../../design";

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

function DetailField(props: { label: string; value?: string | string[] }): React.ReactElement | null {
  if (props.value === undefined || props.value === null) return null;
  const text = Array.isArray(props.value) ? props.value.join(", ") : props.value;
  if (text.trim().length === 0) return null;
  return (
    <Typography>
      <strong>{props.label}:</strong> {text}
    </Typography>
  );
}

function SpeciesDetails(props: { details: PerenualSpeciesDetails }): React.ReactElement {
  const details = props.details;
  return (
    <Stack gap={0.5}>
      <Typography>
        <strong>{details.commonName}</strong>
      </Typography>
      <Typography variant="muted">{details.scientificNames.join("; ")}</Typography>
      <DetailField label="Description" value={details.description} />
      <DetailField label="Family" value={details.family} />
      <DetailField label="Origin" value={details.origin} />
      <DetailField label="Type" value={details.type} />
      <DetailField label="Cycle" value={details.cycle} />
      <DetailField label="Watering" value={details.watering} />
      <DetailField label="Sunlight" value={details.sunlight} />
      <DetailField label="Care level" value={details.careLevel} />
    </Stack>
  );
}

/** Plain-text guide sections, each standalone (CareGuideSection fields). */
function CareGuides(props: { guides: CareGuideSection[] }): React.ReactElement {
  return (
    <Stack gap={0.5}>
      <Typography>
        <strong>Care guides</strong>
      </Typography>
      {props.guides.length === 0 ? (
        // Specific empty state when the provider offers no guide (FR-012);
        // available details remain visible beside it.
        <Typography>Perenual has no care guide for this species.</Typography>
      ) : (
        props.guides.map((section) => (
          <Stack key={section.id} gap={0}>
            <Typography>
              <strong>{section.type}</strong>
            </Typography>
            <Typography>{section.description}</Typography>
          </Stack>
        ))
      )}
    </Stack>
  );
}

function SnapshotCard(props: { snapshot: CareInfoRow }): React.ReactElement {
  const snapshot = props.snapshot;
  return (
    <Card>
      <Stack gap={1}>
        {snapshot.payload.speciesDetails !== undefined ? (
          <SpeciesDetails details={snapshot.payload.speciesDetails} />
        ) : null}
        <CareGuides guides={snapshot.payload.careGuides ?? []} />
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
    <Stack gap={0.5}>
      <button type="button" aria-label={label} disabled={busy || selecting} onClick={onClick}>
        {label}
      </button>
      {busy ? <Typography variant="muted">{busyText}</Typography> : null}
    </Stack>
  );

  const matchRetryButton = actionButton(
    "Try matching again",
    retryMatch,
    matchBusy,
    "Checking Perenual again…",
  );

  let perenualState: React.ReactElement;
  if (matchBroken) {
    // Defensive terminal state for a corrupt persisted record ("matched"
    // without a usable selectedId): specific message + match retry.
    perenualState = (
      <Stack gap={1}>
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
      <Stack gap={1}>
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
      <Stack gap={1}>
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
      <Stack gap={1}>
        {externalProblem !== null ? (
          <Banner kind="warning">{externalProblem}</Banner>
        ) : null}
        <SnapshotCard snapshot={snapshot} />
        {actionButton(
          "Refresh content",
          refreshContent,
          refreshBusy,
          "Refreshing Perenual content…",
        )}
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
              <Stack gap={1}>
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
      <Stack gap={1}>
        <Banner kind="warning">{externalProblem}</Banner>
        {matchRetryButton}
      </Stack>
    );
  } else {
    perenualState = (
      <Typography variant="muted">Looking for a Perenual match…</Typography>
    );
  }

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
            <Stack gap={0.5}>
              {bundled.payload.watering !== undefined ? (
                <Typography>
                  <strong>Water:</strong> {bundled.payload.watering}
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
