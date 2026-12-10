import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  speciesRepository,
  settingsRepository,
  type SpeciesRow,
} from "../../data/repositories";
import {
  defaultEnrichmentService,
  EnrichmentGateError,
  type EnrichmentService,
  type ExternalSearchResult,
} from "../../services/enrichment";
import { PerenualError } from "../../services/perenual";
import { Combobox, Typography, type ComboboxOption } from "../../design";

/** A provider result picked as an EXTERNAL species (003 US3/T037). */
export interface ExternalPick {
  summary: ExternalSearchResult;
  /** Local species id when the provider species is a likely duplicate. */
  duplicateOfLocalSpeciesId?: string;
}

/** Visible safe search failure text; raw provider errors never surface. */
function safeSearchMessage(error: unknown): string {
  if (error instanceof PerenualError || error instanceof EnrichmentGateError) {
    return error.message;
  }
  return "External search is unavailable right now.";
}

/**
 * Combined bundled/external species search (003 US3/T037). The 150 ms
 * bundled debounce and the bundled-only repository query are UNCHANGED; the
 * external search runs only while the connection is active (enabled +
 * configured + not blocked) and otherwise never fires (bundled-only
 * fallback preserved per FR-013). Duplication-free option ids: bundled
 * options keep their catalog slug, external options use `perenual:<id>`.
 */
function SpeciesSearch(props: {
  onSelect: (species: SpeciesRow) => void;
  /** Optional external flow; omitted keeps the bundled-only behavior. */
  onSelectExternal?: (pick: ExternalPick) => void;
  enrichment?: EnrichmentService;
}): React.ReactElement {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 150);
    return (): void => clearTimeout(timer);
  }, [query]);

  const results = useLiveQuery(
    async () => (debounced.length === 0 ? [] : speciesRepository.search(debounced)),
    [debounced],
    [],
  );

  // External availability from the persisted connection state; the actual
  // request gates are enforced again inside the service.
  const settings = useLiveQuery(
    async () => settingsRepository.observe(),
    [],
    undefined,
  );
  const externalActive =
    settings?.enrichmentEnabled === true &&
    typeof settings.enrichmentApiKey === "string" &&
    settings.enrichmentApiKey.length > 0 &&
    settings.enrichmentStatus !== "invalid" &&
    settings.enrichmentStatus !== "forbidden" &&
    settings.enrichmentStatus !== "quota";

  const [externals, setExternals] = useState<ExternalSearchResult[]>([]);
  const [externalStatus, setExternalStatus] = useState<string | null>(null);
  const searchToken = useRef(0);

  // One external search per settled debounced query; a newer query
  // supersedes an older in-flight response (single-flight at the service).
  useEffect(() => {
    if (!externalActive || debounced.length === 0) {
      setExternals([]);
      setExternalStatus(null);
      return;
    }
    const token = searchToken.current + 1;
    searchToken.current = token;
    const service = props.enrichment ?? defaultEnrichmentService();
    void (async () => {
      try {
        const found = await service.searchExternalSpecies(debounced);
        if (searchToken.current !== token) return; // superseded
        setExternals(found);
        setExternalStatus(null);
      } catch (error: unknown) {
        if (searchToken.current !== token) return; // superseded
        setExternals([]);
        setExternalStatus(safeSearchMessage(error));
      }
    })();
  }, [debounced, externalActive, props.enrichment]);

  const bundledOptions: ComboboxOption[] = (results ?? []).map((match) => ({
    id: match.species.id,
    primary: match.species.commonName,
    secondary: match.species.botanicalName,
    originLabel: "Bundled catalog",
  }));

  const externalPickById = new Map<string, ExternalPick>();
  for (const summary of externals) {
    externalPickById.set(`perenual:${summary.id}`, {
      summary,
      ...(summary.duplicateOfLocalSpeciesId !== undefined
        ? { duplicateOfLocalSpeciesId: summary.duplicateOfLocalSpeciesId }
        : {}),
    });
  }
  const externalOptions: ComboboxOption[] = externals.map((summary) => ({
    id: `perenual:${summary.id}`,
    primary: summary.commonName,
    secondary: summary.scientificNames.join("; "),
    originLabel: "Perenual external species",
    ...(summary.duplicateOfLocalSpeciesId !== undefined ? { duplicate: true } : {}),
  }));

  const options: ComboboxOption[] = [...bundledOptions, ...externalOptions];

  const pick = (picked: ComboboxOption | null): void => {
    if (picked === null) return;
    // The Combobox normalizes the pick to the option-id string (its
    // getOptionValue); accept both forms for robustness.
    const pickedId = typeof picked === "string" ? picked : picked.id;
    const externalPick = externalPickById.get(pickedId);
    if (externalPick !== undefined) {
      if (externalPick.duplicateOfLocalSpeciesId !== undefined) {
        // A likely duplicate focuses the EXISTING species flow instead of
        // creating a duplicate catalog entry (FR-014).
        void speciesRepository
          .get(externalPick.duplicateOfLocalSpeciesId)
          .then((row) => {
            if (row !== undefined) props.onSelect(row);
          });
      } else {
        props.onSelectExternal?.(externalPick);
      }
      setQuery("");
      return;
    }
    const row = (results ?? []).find((m) => m.species.id === pickedId)?.species;
    if (row === undefined) return;
    props.onSelect(row);
    setQuery("");
  };

  return (
    <>
      <Combobox
        label="Search species"
        options={options}
        onQueryChange={setQuery}
        onPick={pick}
      />
      {externalStatus !== null ? (
        <Typography variant="muted">{externalStatus}</Typography>
      ) : null}
    </>
  );
}

export default SpeciesSearch;
