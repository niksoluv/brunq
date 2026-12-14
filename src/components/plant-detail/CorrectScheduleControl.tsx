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
import { MAX_INTERVAL_DAYS, isValidISODate } from "../../domain/schedule";
import { ACTIVITY_LABEL } from "../shared/labels";
import type { ActivityType } from "../../domain/types";
import { Banner, Button, Card, Stack, TextField, Typography } from "../../design";

/** Recurring types that may be added manually; watering always exists. */
const MANUAL_TYPES: ("fertilizing" | "repotting" | "humidity")[] = [
  "fertilizing",
  "repotting",
  "humidity",
];

/**
 * The advanced date-correction flow (007 UX-04): direct last-completed /
 * next-due overrides per activity, saved exactly as entered, never touching
 * history records. The duplicate interval editor from before 007 lives on
 * the plant card now (one routine editor); adding a user-selected missing
 * activity (003 US3/T040) stays part of this section.
 */
export function CorrectScheduleControl(props: {
  plant: PlantRow;
  diagnostics?: EnrichmentDiagnostics;
}): React.ReactElement {
  const [missingType, setMissingType] = useState<string>("");
  const [missingInterval, setMissingInterval] = useState<string>("");
  const [addError, setAddError] = useState<string | null>(null);

  const missingTypes = MANUAL_TYPES.filter(
    (type) => !props.plant.activities.some((activity) => activity.type === type),
  );
  const maxSelected =
    missingType === ""
      ? 730
      : MAX_INTERVAL_DAYS[missingType as ActivityType];
  const intervalValid =
    missingType !== "" &&
    /^\d+$/.test(missingInterval) &&
    Number(missingInterval) >= 1 &&
    Number(missingInterval) <= maxSelected;

  const saveCorrection = (updated: PlantActivityRow): Promise<void> =>
    plantsRepository.update(props.plant.id, {
      activities: props.plant.activities.map((candidate) =>
        candidate.type === updated.type ? updated : candidate,
      ),
    });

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
        props.diagnostics !== undefined
          ? { diagnostics: props.diagnostics }
          : {},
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
    <section aria-label="Correct schedule">
      <Typography variant="groupHeading">Correct schedule</Typography>
      <Typography variant="muted">
        Advanced correction: dates are saved exactly as entered; history
        records are never changed here. To change a routine instead, use Edit
        on the plant card above.
      </Typography>
      {props.plant.activities.map((activity) => (
        <CorrectionRow
          key={activity.type}
          activity={activity}
          onSave={saveCorrection}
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
          {addError !== null ? <Typography>{addError}</Typography> : null}
        </Card>
      ) : null}
    </section>
  );
}

/** One activity's direct date correction. Apply is explicitly disabled with
 *  a rendered explanation whenever nothing is changed or a date is
 *  impossible — never silently. */
function CorrectionRow(props: {
  activity: PlantActivityRow;
  onSave: (updated: PlantActivityRow) => Promise<void>;
}): React.ReactElement {
  const activity = props.activity;
  const label = ACTIVITY_LABEL[activity.type];
  const [draftLast, setDraftLast] = useState(activity.lastCompletedAt ?? "");
  const [draftNextDue, setDraftNextDue] = useState(activity.nextDueAt);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nextLast = draftLast === "" ? null : draftLast;
  const lastValid = draftLast === "" || isValidISODate(draftLast);
  const nextValid = isValidISODate(draftNextDue);
  const valid = lastValid && nextValid;
  const unchanged =
    nextLast === activity.lastCompletedAt &&
    draftNextDue === activity.nextDueAt;
  const applyDisabled = !valid || unchanged || saving;

  const apply = (): void => {
    if (applyDisabled) return;
    setSaving(true);
    setError(null);
    void props
      .onSave({ ...activity, lastCompletedAt: nextLast, nextDueAt: draftNextDue })
      .catch(() =>
        setError(
          "Could not save the correction. The schedule is unchanged — please try again.",
        ),
      )
      .finally(() => setSaving(false));
  };

  return (
    <Card>
      <Stack direction="column" gap={1}>
        <Typography variant="cardTitle">{label}</Typography>
        <TextField
          id={`correct-${activity.type}-last`}
          label="Last completed date"
          placeholder="YYYY-MM-DD (blank = never)"
          value={draftLast}
          inputAriaLabel={`${label} last completed date`}
          onChange={setDraftLast}
        />
        <TextField
          id={`correct-${activity.type}-next-due`}
          label="Next due date"
          placeholder="YYYY-MM-DD"
          value={draftNextDue}
          inputAriaLabel={`${label} next due date`}
          onChange={setDraftNextDue}
        />
        <Stack gap={1} wrap>
          <Button
            variant="primary"
            ariaLabel={`Apply ${label} correction`}
            disabled={applyDisabled}
            onClick={apply}
          >
            {saving ? "Saving…" : "Apply correction"}
          </Button>
        </Stack>
        {unchanged && valid ? (
          <Typography variant="muted">
            The schedule already shows these dates — change one of the fields
            above to apply a correction.
          </Typography>
        ) : null}
        {!valid ? (
          <Typography variant="muted">
            Enter real dates as YYYY-MM-DD (last completed may be blank).
          </Typography>
        ) : null}
        {error !== null ? (
          <Banner kind="error" role="alert">
            {error}
          </Banner>
        ) : null}
      </Stack>
    </Card>
  );
}
