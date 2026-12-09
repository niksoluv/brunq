import { useLiveQuery } from "dexie-react-hooks";
import { plantsRepository, type PlantRow } from "../../data/repositories";
import { dueState, todayISO } from "../../domain/schedule";
import {
  DUE_STATE_LABEL,
  plantTitle,
  speciesLabel,
} from "../shared/labels";
import { Card, EmptyState, StatusPill, Typography } from "../../design";
import { navigate } from "../../router";

/** Plant collection (US1). Newest-oldest irrelevant here: stable sort by
 *  name, then addedAt, so the list never jumps while using the app. */
export function PlantListScreen(): React.ReactElement {
  const plants = useLiveQuery(
    async () => plantsRepository.list(),
    [],
    undefined,
  );

  if (plants === undefined) {
    return <Typography variant="muted">Loading plants…</Typography>;
  }
  if (plants.length === 0) {
    return (
      <EmptyState
        message="No plants yet."
        detail="Add your first plant and the app will plan its care for you."
        action={{ label: "Add your first plant", onClick: () => navigate("/add") }}
      />
    );
  }

  const sorted = [...plants].sort(comparePlants);
  return (
    <>
      <Typography variant="screenTitle">My plants</Typography>
      {sorted.map((plant) => (
        <PlantCard key={plant.id} plant={plant} />
      ))}
    </>
  );
}

function PlantCard(props: { plant: PlantRow }): React.ReactElement {
  const plant = props.plant;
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
        aria-label={`Open ${plantTitle(plant)}`}
        onClick={() => navigate(`/plant/${encodeURIComponent(plant.id)}`)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            navigate(`/plant/${encodeURIComponent(plant.id)}`);
          }
        }}
        style={{ cursor: "pointer" }}
      >
        <Typography variant="cardTitle">{plantTitle(plant)}</Typography>
        <Typography variant="muted">{speciesLabel(plant)}</Typography>
        {nextWatering !== undefined && badge !== undefined ? (
          <Typography variant="muted">
            <StatusPill state={badgeState!} label={badge} />{" "}
            Next watering: {nextWatering.nextDueAt}
          </Typography>
        ) : null}
      </div>
    </Card>
  );
}

function comparePlants(a: PlantRow, b: PlantRow): number {
  return (a.addedAt.localeCompare(b.addedAt)) ||
    (a.displayName ?? "").localeCompare(b.displayName ?? "") ||
    a.id.localeCompare(b.id);
}
