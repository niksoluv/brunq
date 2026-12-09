import { useState } from "react";
import {
  plantsRepository,
  type PlantRow,
  type PlantActivityRow,
} from "../../data/repositories";
import { adjustActivity, todayISO } from "../../domain/schedule";
import { ACTIVITY_LABEL, DUE_STATE_LABEL } from "../shared/labels";
import { dueState } from "../../domain/schedule";
import { Button, Card, Stack, TextField, Typography } from "../../design";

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
  const invalid = !/^\d+$/.test(draft) || Number(draft) < 1 || Number(draft) > 365;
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
            max={365}
            inputAriaLabel={`${ACTIVITY_LABEL[activity.type]} interval (days)`}
            onChange={setDraft}
          />
        </div>
        <Button disabled={invalid} onClick={() => props.onApply(draft)}>
          Apply
        </Button>
      </Stack>
    </Card>
  );
}
