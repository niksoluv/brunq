import type { PlantRow, SpeciesRow } from "../../data/repositories";
import { dueState, todayISO } from "../../domain/schedule";
import type { PlantActivityRow } from "../../data/repositories";
import {
  ACTIVITY_LABEL,
  DUE_STATE_LABEL,
  GENERIC_SPECIES_LABEL,
} from "../shared/labels";
import { Card, StatusPill, Typography } from "../../design";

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
      <Typography variant="screenTitle">Care plan</Typography>
      {generic ? (
        <Typography variant="muted">
          {GENERIC_SPECIES_LABEL} — the schedule is a conservative default.
          {props.plant.speciesId === null ? (
            ""
          ) : (
            " (This species is missing from the catalog.)"
          )}
        </Typography>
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
  return (
    <Card>
      <Typography variant="cardTitle">{ACTIVITY_LABEL[activity.type]}</Typography>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <StatusPill state={state} label={DUE_STATE_LABEL[state]} />
        <Typography variant="muted">
          Every {activity.intervalDays} days · next due {activity.nextDueAt}
        </Typography>
      </div>
      {activity.lastCompletedAt !== null ? (
        <Typography variant="muted">Last completed: {activity.lastCompletedAt}</Typography>
      ) : null}
    </Card>
  );
}
