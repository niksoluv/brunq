import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  careInfoRepository,
  type CareInfoRow,
  type PlantRow,
  type SpeciesRow,
} from "../../data/repositories";
import { getCareInfo } from "../../services/enrichment";
import { Banner } from "../shared/Banner";
import { EmptyState } from "../shared/EmptyState";

/**
 * Care information & tips with attribution (US3, FR-008..010). Reads the
 * cache live and populates it from the bundled adapter when needed; an
 * offline device still sees cached info with its fetch date (FR-010).
 */
export function InfoSection(props: {
  plant: PlantRow;
  species?: SpeciesRow | null;
}): React.ReactElement | null {
  const species = props.species;
  const useInfoFor = species?.id ?? null;

  const rows = useLiveQuery(
    async () =>
      useInfoFor === null
        ? []
        : careInfoRepository.bySpecies(useInfoFor),
    [useInfoFor],
    undefined,
  );

  // Populate outside the live query: a write may never run inside one.
  useEffect(() => {
    if (species !== undefined && species !== null && (rows?.length ?? 0) === 0) {
      void getCareInfo(species).catch((error: unknown) => {
        console.error("Care info fetch failed:", error);
      });
    }
  }, [species, rows?.length]);

  if (useInfoFor === null) {
    return (
      <EmptyState
        message="No tips yet."
        detail="This plant is tracked without species knowledge, so there is no species advice to show."
      />
    );
  }

  const newest: CareInfoRow | undefined = (rows ?? [])
    .slice()
    .sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))[0];

  const offline = !window.navigator.onLine;

  return (
    <section aria-label="Care information">
      <h3 className="group-heading">Care information</h3>
      {offline ? (
        <Banner kind="warning">
          Offline — showing care information cached on {newest?.fetchedAt ?? "this device"}.
        </Banner>
      ) : null}
      {rows === undefined ? (
        <p className="muted">Loading care information…</p>
      ) : newest === undefined ? (
        <p className="muted">Care information is being prepared…</p>
      ) : (
        <div className="card">
          {newest.payload.watering !== undefined ? (
            <p>
              <strong>Water:</strong> {newest.payload.watering}
            </p>
          ) : null}
          {newest.payload.light !== undefined ? (
            <p>
              <strong>Light:</strong> {newest.payload.light}
            </p>
          ) : null}
          {newest.payload.temperature !== undefined ? (
            <p>
              <strong>Temperature:</strong> {newest.payload.temperature}
            </p>
          ) : null}
          {newest.payload.tips.length > 0 ? (
            <>
              <p>
                <strong>Tips</strong>
              </p>
              <ul>
                {newest.payload.tips.map((tip, index) => (
                  <li key={index}>{tip}</li>
                ))}
              </ul>
            </>
          ) : null}
          <p className="attribution">
            Source: {newest.sourceName} · {newest.sourceUrl} · Fetched:{" "}
            {newest.fetchedAt}
          </p>
        </div>
      )}
    </section>
  );
}
