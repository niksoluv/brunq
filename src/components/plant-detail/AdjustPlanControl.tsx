import { useState } from "react";
import {
  plantsRepository,
  type PlantRow,
  type PlantActivityRow,
} from "../../data/repositories";
import {
  addManualActivity,
  type EnrichmentDiagnostics,
} from "../../services/enrichment";
import { adjustActivity, MAX_INTERVAL_DAYS, todayISO } from "../../domain/schedule";
import { ACTIVITY_LABEL, DUE_STATE_LABEL } from "../shared/labels";
import { dueState } from "../../domain/schedule";
import type { ActivityType } from "../../domain/types";
import { Button, Card, Stack, TextField, Typography } from "../../design";

/** Recurring types that may be added manually; watering always exists. */
const MANUAL_TYPES: ("fertilizing" | "repotting" | "humidity")[] = [
  "fertilizing",
  "repotting",
  "humidity",
];

/**
 * Per-plant interval adjustments (US4 / FR-011) plus the manual addition of
 * a user-selected missing fertilizing/repotting/humidity activity
 * (US3/T040): the interval is explicit (integer 1–365), the new activity
 * anchors at the CURRENT date, every existing activity and all history are
 * preserved, nothing is added by default, and one sanitized addActivity
 * event is emitted per completed addition.
 */
export function AdjustPlanControl(props: {
  plant: PlantRow;
  diagnostics?: EnrichmentDiagnostics;
}): React.ReactElement {
  const today = todayISO();
  const [missingType, setMissingType] = useState<string>("");
  const [missingInterval, setMissingInterval] = useState<string>("");
  const [addError, setAddError] = useState<string | null>(null);

  const missingTypes = MANUAL_TYPES.filter(
    (type) => !props.plant.activities.some((activity) => activity.type === type),
  );
  const maxSelected = missingType === "" ? 730 : MAX_INTERVAL_DAYS[missingType as ActivityType];
  const intervalValid =
    missingType !== "" && /^\d+$/.test(missingInterval) &&
    Number(missingInterval) >= 1 && Number(missingInterval) <= maxSelected;

  const applyAdjustment = async (
    activity: PlantActivityRow,
    rawValue: string,
  ): Promise<void> => {
    const parsed = Number(rawValue);
    const max = MAX_INTERVAL_DAYS[activity.type];
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) {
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

  const onAddMissing = async (): Promise<void> => {
    if (missingType === "" || !intervalValid) return;
    setAddError(null);
    try {
      await addManualActivity(
        {
          plant: props.plant,
          type: missingType as "fertilizing" | "repotting" | "humidity",
          intervalDays: Number(missingInterval),
        },
        props.diagnostics !== undefined ? { diagnostics: props.diagnostics } : {},
      );
      setMissingType("");
      setMissingInterval("");
    } catch (error: unknown) {
      // Visible, safe failure message; the raw error is never rendered.
      setAddError(
        error instanceof Error
          ? error.message
          : "Adding the activity failed. Try again.",
      );
    }
  };

  return (
    <section aria-label="Adjust plan">
      <Typography variant="groupHeading">Adjust plan</Typography>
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
      {missingTypes.length > 0 ? (
        <Card>
          <Stack gap={1.5} wrap>
            <div>
              <select
                id="missing-activity"
                aria-label="Add missing activity"
                value={missingType}
                onChange={(event) => {
                  setMissingType(event.target.value);
                  setAddError(null);
                }}
                style={{ minWidth: 160 }}
              >
                <option value="">Choose type…</option>
                {missingTypes.map((type) => (
                  <option key={type} value={type}>
                    {ACTIVITY_LABEL[type]}
                  </option>
                ))}
              </select>
            </div>
            <div style={{ width: 120 }}>
              <TextField
                id="missing-interval"
                label="Interval for the new activity"
                value={missingInterval}
                type="number"
                min={1}
                max={maxSelected}
                inputAriaLabel="Interval for the new activity (days)"
                onChange={setMissingInterval}
              />
            </div>
            <Button
              disabled={!intervalValid}
              onClick={() => {
                void onAddMissing();
              }}
            >
              Add activity
            </Button>
          </Stack>
          <Typography variant="muted">
            The new activity anchors at today; existing activities and history
            never change.
          </Typography>
          {missingType !== "" && !intervalValid ? (
            <Typography>
              The interval must be a whole number of days from 1 to {maxSelected}.
            </Typography>
          ) : null}
          {addError !== null ? (
            <Typography>{addError}</Typography>
          ) : null}
        </Card>
      ) : null}
      <Typography variant="muted">
        Adjustments affect future occurrences only; history never changes.
      </Typography>
    </section>
  );
}

function AdjustRow(props: {
  activity: PlantActivityRow;
  today: string;
  onApply: (rawValue: string) => void;
}): React.ReactElement {
  const [draft, setDraft] = useState(String(props.activity.intervalDays));
  const max = MAX_INTERVAL_DAYS[props.activity.type];
  const invalid = !/^\d+$/.test(draft) || Number(draft) < 1 || Number(draft) > max;
  const activity = props.activity;
  const state = dueState(activity, props.today);

  return (
    <Card>
      <Stack gap={1.5} wrap>
        <div style={{ flex: 1 }}>
          <Typography variant="cardTitle">{ACTIVITY_LABEL[activity.type]}</Typography>
          <Typography variant="muted">
            {DUE_STATE_LABEL[state]} · next due {activity.nextDueAt}
          </Typography>
        </div>
        <div style={{ width: 90 }}>
          <TextField
            label="Days"
            value={draft}
            type="number"
            min={1}
            max={max}
            inputAriaLabel={`${ACTIVITY_LABEL[activity.type]} interval (days)`}
            onChange={setDraft}
          />
        </div>
        <Button disabled={invalid} onClick={() => props.onApply(draft)}>
          Apply
        </Button>
      </Stack>
      {invalid && /^\d+$/.test(draft) ? (
        <Typography variant="muted">
          Valid range: 1–{max} days for {ACTIVITY_LABEL[activity.type].toLowerCase()}.
        </Typography>
      ) : null}
    </Card>
  );
}
