import type { PlantRow, SpeciesRow } from "../../data/repositories";
import { dueState, todayISO } from "../../domain/schedule";
import type { PlantActivityRow } from "../../data/repositories";
import {
  ACTIVITY_LABEL,
  DUE_STATE_LABEL,
  GENERIC_SPECIES_LABEL,
} from "../shared/labels";

/**
 * The derived care plan view (US1 acceptance 4): every activity with its
 * interval, next due date, and due badge. Completion lives on the Overview
 * screen (US2) — this section is read-only.
 */
export function PlanSection(props: {
  plant: PlantRow;
  species?: SpeciesRow | null;
}): React.ReactElement {
  const today = todayISO();
  const generic =
    props.plant.speciesId === null || props.species === undefined || props.species === null;

  return (
    <section aria-label="Care plan">
      <h2 className="screen-title">Care plan</h2>
      {generic ? (
        <p className="muted">
          {GENERIC_SPECIES_LABEL} — the schedule is a conservative default.
          {props.plant.speciesId === null ? (
            ""
          ) : (
            " (This species is missing from the catalog.)"
          )}
        </p>
      ) : null}
      {props.plant.activities.map((activity) => (
        <ActivityRow
          key={activity.type}
          activity={activity}
          today={today}
        />
      ))}
    </section>
  );
}

function ActivityRow(props: {
  activity: PlantActivityRow;
  today: string;
}): React.ReactElement {
  const activity = props.activity;
  const state = dueState(activity, props.today);
  const badgeClass = `badge badge-${state.replace("_", "-")}`;
  return (
    <div className="card">
      <h3 className="plant-card-title">{ACTIVITY_LABEL[activity.type]}</h3>
      <p>
        <span className={badgeClass}>{DUE_STATE_LABEL[state]}</span>{" "}
        Every {activity.intervalDays} days · next due {activity.nextDueAt}
      </p>
      {activity.lastCompletedAt !== null ? (
        <p className="muted">Last completed: {activity.lastCompletedAt}</p>
      ) : null}
    </div>
  );
}
