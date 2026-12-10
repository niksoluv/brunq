import { useLiveQuery } from "dexie-react-hooks";
import { plantsRepository, speciesRepository } from "../../data/repositories";
import { PlanSection } from "./PlanSection";
import { InfoSection } from "./InfoSection";
import { AdjustPlanControl } from "./AdjustPlanControl";
import { HistorySection } from "./HistorySection";
import { EditDeleteSection } from "./EditDeleteSection";
import { EmptyState, Typography } from "../../design";
import { navigate } from "../../router";
import { plantTitle } from "../shared/labels";
import type { EnrichmentService } from "../../services/enrichment";

/**
 * Plant detail (US1+US3+US4): header, plan, care info/tips, plan
 * adjustments, immutable history, edit + confirmed delete. The optional
 * enrichment seam is forwarded to the InfoSection (tests inject a
 * fixture-backed service; production uses the default singleton).
 */
export function PlantDetailScreen(props: {
  plantId: string;
  enrichment?: EnrichmentService;
}): React.ReactElement {
  const plant = useLiveQuery(
    async () => {
      const row = await plantsRepository.get(props.plantId);
      return row ?? null;
    },
    [props.plantId],
    undefined,
  );
  const species = useLiveQuery(
    async () =>
      plant?.speciesId == null
        ? Promise.resolve(null)
        : speciesRepository.get(plant.speciesId),
    [plant?.speciesId],
    null,
  );

  if (plant === undefined) {
    return <Typography variant="muted">Loading…</Typography>;
  }
  if (plant === null) {
    return (
      <EmptyState
        message="Plant not found."
        detail="It may have been deleted on this device."
        action={{ label: "Back to plants", onClick: () => navigate("/plants") }}
      />
    );
  }

  return (
    <>
      <Typography variant="screenTitle">{plantTitle(plant, species)}</Typography>
      {plant.location !== undefined ? (
        <Typography variant="muted">Location: {plant.location}</Typography>
      ) : null}
      <EditDeleteSection plant={plant} species={species} />
      <PlanSection plant={plant} species={species} />
      <InfoSection plant={plant} species={species} enrichment={props.enrichment} />
      <AdjustPlanControl plant={plant} />
      <HistorySection plantId={plant.id} />
    </>
  );
}
