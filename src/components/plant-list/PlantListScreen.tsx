import { useLiveQuery } from "dexie-react-hooks";
import { plantsRepository, type PlantRow } from "../../data/repositories";
import { dueState, todayISO } from "../../domain/schedule";
import {
  DUE_STATE_LABEL,
  plantTitle,
  speciesLabel,
} from "../shared/labels";
import { EmptyState } from "../shared/EmptyState";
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
    return <p className="muted">Loading plants…</p>;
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
      <h2 className="screen-title">My plants</h2>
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

  return (
    <div
      className="card"
      role="button"
      tabIndex={0}
      onClick={() => navigate(`/plant/${encodeURIComponent(plant.id)}`)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          navigate(`/plant/${encodeURIComponent(plant.id)}`);
        }
      }}
      aria-label={`Open ${plantTitle(plant)}`}
    >
      <h3 className="plant-card-title">{plantTitle(plant)}</h3>
      <p className="muted">{speciesLabel(plant)}</p>
      {nextWatering !== undefined && badge !== undefined ? (
        <p>
          <span className={`badge badge-${dueState(nextWatering, today).replace("_", "-")}`}>
            {badge}
          </span>{" "}
          Next watering: {nextWatering.nextDueAt}
        </p>
      ) : null}
    </div>
  );
}

function comparePlants(a: PlantRow, b: PlantRow): number {
  return (a.addedAt.localeCompare(b.addedAt)) ||
    (a.displayName ?? "").localeCompare(b.displayName ?? "") ||
    a.id.localeCompare(b.id);
}
