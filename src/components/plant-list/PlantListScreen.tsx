import { useLiveQuery } from "dexie-react-hooks";
import {
  plantsRepository,
  speciesRepository,
  type PerenualImage,
  type PlantRow,
  type SpeciesRow,
} from "../../data/repositories";
import { loadPerenualImage } from "../../services/perenual-match";
import { dueState, todayISO } from "../../domain/schedule";
import {
  DUE_STATE_LABEL,
  plantTitle,
  speciesLabel,
} from "../shared/labels";
import {
  Card,
  EmptyState,
  PlantImage,
  Stack,
  StatusPill,
  Typography,
} from "../../design";
import { navigate } from "../../router";

/**
 * One plants-list display row (005 data-model.md "Read models → Plant list
 * row"): the plant, its species, and the thumbnail from the species'
 * IDENTITY-CHECKED cached provider snapshot. Nothing here performs a request
 * on render.
 */
interface PlantListRow {
  plant: PlantRow;
  species: SpeciesRow | null;
  image?: PerenualImage;
}

/** Plant collection (US1). Stable sort by addedAt/name/id so the list never
 *  jumps while using the app. The single live read joins plants → species →
 *  identity-checked snapshot (005 contracts/plant-imagery-ui.md §5). */
export function PlantListScreen(): React.ReactElement {
  const rows = useLiveQuery(
    async (): Promise<PlantListRow[]> => {
      const plants = await plantsRepository.list();
      return Promise.all(
        plants.map(async (plant): Promise<PlantListRow> => {
          const species =
            plant.speciesId === null
              ? undefined
              : await speciesRepository.get(plant.speciesId);
          const image = await loadPerenualImage(species);
          return {
            plant,
            species: species ?? null,
            ...(image !== undefined ? { image } : {}),
          };
        }),
      );
    },
    [],
    undefined,
  );

  if (rows === undefined) {
    return <Typography variant="muted">Loading plants…</Typography>;
  }
  if (rows.length === 0) {
    return (
      <EmptyState
        message="No plants yet."
        detail="Add your first plant and the app will plan its care for you."
        action={{ label: "Add your first plant", onClick: () => navigate("/add") }}
      />
    );
  }

  const sorted = [...rows].sort((a, b) => comparePlants(a.plant, b.plant));
  return (
    <>
      <Typography variant="screenTitle">My plants</Typography>
      {sorted.map((row) => (
        <PlantCard key={row.plant.id} row={row} />
      ))}
    </>
  );
}

function PlantCard(props: { row: PlantListRow }): React.ReactElement {
  const plant = props.row.plant;
  // Visible text and the card's accessible name stay exactly as before 005.
  // The species in the read model feeds the image join and, for an unnamed
  // plant, the thumbnail's accessible name (FR-004).
  const title = plantTitle(plant);
  const today = todayISO();
  const nextWatering = plant.activities.find((a) => a.type === "watering");
  const badge =
    nextWatering !== undefined
      ? DUE_STATE_LABEL[dueState(nextWatering, today)]
      : undefined;
  const badgeState =
    nextWatering !== undefined ? dueState(nextWatering, today) : undefined;

  return (
    <Card>
      <div
        role="button"
        tabIndex={0}
        aria-label={`Open ${title}`}
        onClick={() => navigate(`/plant/${encodeURIComponent(plant.id)}`)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            navigate(`/plant/${encodeURIComponent(plant.id)}`);
          }
        }}
        style={{ cursor: "pointer" }}
      >
        <Stack gap={1.5}>
          <PlantImage
            src={props.row.image?.thumbnailUrl ?? null}
            alt={plantTitle(plant, props.row.species)}
            variant="thumbnail"
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <Typography variant="cardTitle">{title}</Typography>
            {/* UX-01: the joined species must drive the label, or My plants
             *  shows "Species unknown" for a plant whose detail page is
             *  species-specific. `species ?? null` keeps the generic label
             *  only when the identity is really absent. */}
            <Typography variant="muted">
              {speciesLabel(plant, props.row.species)}
            </Typography>
            {nextWatering !== undefined && badge !== undefined ? (
              // 007 UX-16: the Chip renders a div — never nest it in a
              // paragraph Typography; this muted line is a block wrapper.
              <div>
                <StatusPill state={badgeState!} label={badge} />{" "}
                Next watering: {nextWatering.nextDueAt}
              </div>
            ) : null}
            {props.row.image !== undefined ? (
              <Typography variant="attribution">Photo: Perenual</Typography>
            ) : null}
          </div>
        </Stack>
      </div>
    </Card>
  );
}

function comparePlants(a: PlantRow, b: PlantRow): number {
  return (a.addedAt.localeCompare(b.addedAt)) ||
    (a.displayName ?? "").localeCompare(b.displayName ?? "") ||
    a.id.localeCompare(b.id);
}
