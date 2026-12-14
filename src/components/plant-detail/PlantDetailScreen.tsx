import { useLiveQuery } from "dexie-react-hooks";
import { EmptyState, NavLink, Typography } from "../../design";
import {
  careInfoRepository,
  plantsRepository,
  speciesRepository,
} from "../../data/repositories";
import { ScheduleCard } from "./ScheduleCard";
import { InfoSection } from "./InfoSection";
import { CorrectScheduleControl } from "./CorrectScheduleControl";
import { HistorySection } from "./HistorySection";
import { EditDeleteSection } from "./EditDeleteSection";
import { navigate } from "../../router";
import type { EnrichmentService } from "../../services/enrichment";
import { perenualSpeciesPageUrl } from "../../services/perenual-links";
import {
  confirmedExternalId,
  identityCheckedImage,
} from "../../services/perenual-match";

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

  // Identity-checked cached provider content (005): the snapshot is read only
  // while its external ID still equals the species' confirmed match.
  const selectedId = confirmedExternalId(species);
  const snapshot = useLiveQuery(
    async () => {
      if (species === null || species === undefined || selectedId === null) {
        return null;
      }
      const row = await careInfoRepository.perenualSnapshot(
        species.id,
        selectedId,
      );
      return row ?? null;
    },
    [species?.id, selectedId],
    null,
  );

  // Render-time identity guard (005 FR-009): useLiveQuery retains the previous
  // result across a deps change, so an image/license is passed on only when
  // the resolved snapshot still belongs to the CURRENT confirmed identity.
  const image = identityCheckedImage(snapshot, selectedId);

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
      {/* 007 UX-12: make the collection → detail hierarchy explicit. A plain
       *  hash anchor keeps the hash router (browser-back) working. */}
      <nav aria-label="Collection breadcrumb">
        <NavLink href="#/plants">← My plants</NavLink>
      </nav>
      <ScheduleCard
        plant={plant}
        species={species}
        image={image}
        providerPageUrl={
          selectedId !== null ? perenualSpeciesPageUrl(selectedId) : undefined
        }
      />
      <EditDeleteSection plant={plant} species={species} />
      <InfoSection plant={plant} species={species} enrichment={props.enrichment} />
      <CorrectScheduleControl plant={plant} />
      <HistorySection plantId={plant.id} />
    </>
  );
}
