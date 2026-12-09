import { useState } from "react";
import {
  plantsRepository,
  type PlantRow,
  type PlantActivityRow,
} from "../../data/repositories";
import { adjustActivity, todayISO } from "../../domain/schedule";
import { ACTIVITY_LABEL, DUE_STATE_LABEL } from "../shared/labels";
import { dueState } from "../../domain/schedule";

/**
 * Per-plant interval adjustments (US4 / FR-011): future-only, history
 * untouched; the species baseline stays the fallback for the effective
 * interval rule (data-model.md → PlantActivityState.intervalDays).
 */
export function AdjustPlanControl(props: {
  plant: PlantRow;
}): React.ReactElement {
  const today = todayISO();

  const applyAdjustment = async (
    activity: PlantActivityRow,
    rawValue: string,
  ): Promise<void> => {
    const parsed = Number(rawValue);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 365) {
      console.error(`Invalid interval: ${rawValue}`);
      return;
    }
    if (parsed === activity.intervalDays) return;
    const adjusted = adjustActivity(activity, parsed, props.plant.addedAt);
    await plantsRepository.update(props.plant.id, {
      activities: props.plant.activities.map((candidate) =>
        candidate.type === activity.type ? adjusted : candidate,
      ),
    });
  };

  return (
    <section aria-label="Adjust plan">
      <h3 className="group-heading">Adjust plan</h3>
      {props.plant.activities.map((activity) => (
        <AdjustRow
          key={activity.type}
          activity={activity}
          today={today}
          onApply={(raw) => {
            void applyAdjustment(activity, raw).catch((error: unknown) => {
              console.error("Adjustment failed:", error);
            });
          }}
        />
      ))}
      <p className="muted">
        Adjustments affect future occurrences only; history never changes.
      </p>
    </section>
  );
}

function AdjustRow(props: {
  activity: PlantActivityRow;
  today: string;
  onApply: (rawValue: string) => void;
}): React.ReactElement {
  const [draft, setDraft] = useState(String(props.activity.intervalDays));
  const invalid = !/^\d+$/.test(draft) || Number(draft) < 1 || Number(draft) > 365;
  const activity = props.activity;
  const state = dueState(activity, props.today);

  return (
    <div className="card">
      <div className="task-row">
        <div className="grow">
          <h4 className="plant-card-title" style={{ margin: 0 }}>
            {ACTIVITY_LABEL[activity.type]}
          </h4>
          <p className="muted" style={{ margin: 0 }}>
            {DUE_STATE_LABEL[state]} · next due {activity.nextDueAt}
          </p>
        </div>
        <label
          className="field-label"
          htmlFor={`interval-${activity.type}`}
          style={{ margin: 0 }}
        >
          Days
        </label>
        <input
          id={`interval-${activity.type}`}
          type="number"
          min={1}
          max={365}
          style={{ width: 90 }}
          value={draft}
          aria-label={`${ACTIVITY_LABEL[activity.type]} interval (days)`}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button
          type="button"
          className="btn"
          disabled={invalid}
          onClick={() => {
            props.onApply(draft);
          }}
        >
          Apply
        </button>
      </div>
    </div>
  );
}
