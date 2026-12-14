import { useState } from "react";
import {
  completeCareActivity,
  plantsRepository,
  undoCompletedActivity,
  type ActivityType,
  type PerenualImage,
  type PlantActivityRow,
  type PlantRow,
  type SpeciesRow,
} from "../../data/repositories";
import {
  dueState,
  isValidISODate,
  nextDueAt,
  todayISO,
} from "../../domain/schedule";
import {
  ACTIVITY_LABEL,
  COMPLETED_VERB,
  DUE_STATE_LABEL,
  GENERIC_SPECIES_LABEL,
  plantTitle,
} from "../shared/labels";
import {
  ACTIVITY_DATE_COLOR,
  ActivityAction,
  Banner,
  Button,
  Card,
  ExternalLink,
  PlantImage,
  Stack,
  StatusPill,
  TextField,
  Typography,
} from "../../design";

/** Follow-up (user request): only the routine watering/fertilizing entries
 *  are correctable inline; repotting/humidity stay read-only on this card. */
const EDITABLE_TYPES: ReadonlySet<ActivityType> = new Set<ActivityType>([
  "watering",
  "fertilizing",
]);

export type SaveActivities = (
  plantId: string,
  activities: PlantActivityRow[],
) => Promise<void>;

/**
 * The leading plant card (004, contracts/plant-detail-ui.md §2): identity
 * header (display name, botanical secondary text, location), one schedule row
 * per tracked activity, and a right-edge rail of circular one-tap completion
 * actions. Replaces the read-only plan view (research.md R1).
 *
 * Completion reuses the repository's `completeCareActivity` transaction — the
 * same one-action contract the Overview screen uses — so the plan and history
 * can never drift apart; failures surface as a specific visible message while
 * the transaction's atomicity keeps the pre-tap schedule.
 *
 * Watering/fertilizing entries can also be corrected inline (interval, next
 * due date, last completed date) through the repository contract; validation
 * keeps impossible values out and a failed save keeps the form editable.
 */
export function ScheduleCard(props: {
  plant: PlantRow;
  species?: SpeciesRow | null;
  /** Identity-checked cached provider image (005); absent → placeholder. */
  image?: PerenualImage;
  /** Derived public species page, present only for a confirmed match (005). */
  providerPageUrl?: string;
  /** Injectable completion seam (defaults to the real one-action contract;
   *  tests use it to force in-flight and failure states deterministically). */
  complete?: typeof completeCareActivity;
  /** Injectable undo seam (007 UX-03; defaults to the real transaction). */
  undo?: typeof undoCompletedActivity;
  /** Injectable activity-save seam (defaults to the plant repository). */
  save?: SaveActivities;
}): React.ReactElement {
  const complete = props.complete ?? completeCareActivity;
  const undoCompletion = props.undo ?? undoCompletedActivity;
  const saveActivities: SaveActivities =
    props.save ??
    ((plantId, activities) => plantsRepository.update(plantId, { activities }));
  const today = todayISO();
  const species = props.species ?? null;
  const title = plantTitle(props.plant, species);
  const generic = props.plant.speciesId === null || species === null;
  const [busyTypes, setBusyTypes] = useState<readonly ActivityType[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    message: string;
    type: ActivityType;
  } | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);

  const runCompletion = (type: ActivityType): void => {
    // A second tap on the same action is a no-op while in flight; other
    // activities' buttons stay enabled.
    if (busyTypes.includes(type)) return;
    setBusyTypes((current) => [...current, type]);
    setFailure(null);
    setSuccess(null);
    const activity = props.plant.activities.find(
      (candidate) => candidate.type === type,
    );
    void complete({ plant: props.plant, type, completedAt: todayISO() })
      .then(() =>
        setSuccess({
          message: `${COMPLETED_VERB[type]} ${title} · next due ${nextDueAt(
            todayISO(),
            activity?.intervalDays ?? 1,
          )}`,
          type,
        }),
      )
      .catch(() =>
        setFailure(
          `Could not record the ${ACTIVITY_LABEL[type]} completion. ` +
            "Your schedule is unchanged — please try again.",
        ),
      )
      .finally(() =>
        setBusyTypes((current) =>
          current.filter((candidate) => candidate !== type),
        ),
      );
  };

  /** 007 UX-03: the just-recorded completion stays reversible in place — the
   *  same transaction the history surface uses, so plan and history agree. */
  const runUndo = (type: ActivityType): void => {
    if (undoBusy) return; // one undo in flight at a time
    setUndoBusy(true);
    void undoCompletion({
      plantId: props.plant.id,
      type,
      addedAt: props.plant.addedAt,
    })
      .then(() => setSuccess(null))
      .catch(() => {
        setSuccess(null);
        setFailure(
          `Could not undo the ${ACTIVITY_LABEL[type]} completion. ` +
            "Your schedule is unchanged — please try again.",
        );
      })
      .finally(() => setUndoBusy(false));
  };

  const saveOne = (updated: PlantActivityRow): Promise<void> =>
    saveActivities(
      props.plant.id,
      props.plant.activities.map((candidate) =>
        candidate.type === updated.type ? updated : candidate,
      ),
    );

  return (
    <section aria-label="Care plan">
      <Card>
        <Stack direction="column" gap={1.5}>
          <PlantCardHeader
            plant={props.plant}
            species={species}
            title={title}
            generic={generic}
            image={props.image}
            providerPageUrl={props.providerPageUrl}
          />
          {failure !== null ? (
            <Banner kind="error" role="alert">
              {failure}
            </Banner>
          ) : null}
          {success !== null ? (
            // 007 UX-03: immediate confirmation with the in-place undo.
            <Banner kind="success" role="status">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <span>{success.message}</span>
                <Button
                  ariaLabel={`Undo ${ACTIVITY_LABEL[success.type]} for ${title}`}
                  disabled={undoBusy}
                  onClick={() => runUndo(success.type)}
                  variant="primary"
                >
                  {undoBusy ? "Undoing…" : "Undo"}
                </Button>
              </div>
            </Banner>
          ) : null}
          {props.plant.activities.map((activity) => (
            <ScheduleRow
              key={activity.type}
              activity={activity}
              today={today}
              title={title}
              busy={busyTypes.includes(activity.type)}
              onComplete={() => runCompletion(activity.type)}
              editable={EDITABLE_TYPES.has(activity.type)}
              onSave={saveOne}
            />
          ))}
        </Stack>
      </Card>
    </section>
  );
}

/** The card's identity block: hero image + credit, name/botanical/location,
 *  and the provider page link. Keeps the schedule card's render body focused
 *  on the schedule itself. */
function PlantCardHeader(props: {
  plant: PlantRow;
  species: SpeciesRow | null;
  title: string;
  generic: boolean;
  image?: PerenualImage;
  providerPageUrl?: string;
}): React.ReactElement {
  return (
    <header>
      <Stack direction="column" gap={1}>
        <PlantImage
          src={props.image?.url ?? null}
          alt={props.title}
          variant="hero"
        />
        {props.image !== undefined ? <PhotoCredit image={props.image} /> : null}
        <div>
          <Typography variant="screenTitle">{props.title}</Typography>
          {props.species !== null ? (
            <Typography variant="muted">{props.species.botanicalName}</Typography>
          ) : null}
          {props.plant.location !== undefined ? (
            <Typography variant="muted">
              Location: {props.plant.location}
            </Typography>
          ) : null}
          {props.generic ? (
            <Typography variant="muted">
              {GENERIC_SPECIES_LABEL} — the schedule is a conservative default.
              {props.plant.speciesId === null
                ? ""
                : " (This species is missing from the catalog.)"}
            </Typography>
          ) : null}
        </div>
        {props.providerPageUrl !== undefined ? (
          <ExternalLink
            href={props.providerPageUrl}
            ariaLabel="View on Perenual (opens in a new tab)"
          >
            View on Perenual
          </ExternalLink>
        ) : null}
      </Stack>
    </header>
  );
}

/** Provider photo credit: license link when a URL exists (named or
 *  "License"), plain license text when only a name exists, provider-only
 *  otherwise. */
function PhotoCredit(props: { image: PerenualImage }): React.ReactElement {
  const label = props.image.licenseName ?? "License";
  const hasLicense =
    props.image.licenseName !== undefined || props.image.licenseUrl !== undefined;
  return (
    <Typography variant="attribution">
      Photo: Perenual
      {hasLicense ? " · " : null}
      {props.image.licenseUrl !== undefined ? (
        <ExternalLink
          href={props.image.licenseUrl}
          dataLicenseUrl={props.image.licenseUrl}
          ariaLabel={`${label} (opens in a new tab)`}
        >
          {label}
        </ExternalLink>
      ) : (
        props.image.licenseName ?? null
      )}
    </Typography>
  );
}

function ScheduleRow(props: {
  activity: PlantActivityRow;
  today: string;
  title: string;
  busy: boolean;
  onComplete: () => void;
  editable: boolean;
  onSave: (updated: PlantActivityRow) => Promise<void>;
}): React.ReactElement {
  const activity = props.activity;
  const label = ACTIVITY_LABEL[activity.type];
  const state = dueState(activity, props.today);
  const [editing, setEditing] = useState(false);
  const [draftInterval, setDraftInterval] = useState(String(activity.intervalDays));
  const [draftNextDue, setDraftNextDue] = useState(activity.nextDueAt);
  const [draftLast, setDraftLast] = useState(activity.lastCompletedAt ?? "");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const intervalValid =
    /^\d+$/.test(draftInterval) &&
    Number(draftInterval) >= 1 &&
    Number(draftInterval) <= 365;
  const nextDueValid = isValidISODate(draftNextDue);
  const lastValid = draftLast === "" || isValidISODate(draftLast);
  const formValid = intervalValid && nextDueValid && lastValid;

  const startEditing = (): void => {
    setDraftInterval(String(activity.intervalDays));
    setDraftNextDue(activity.nextDueAt);
    setDraftLast(activity.lastCompletedAt ?? "");
    setSaveError(null);
    setEditing(true);
  };

  const save = (): void => {
    if (!formValid || saving) return;
    const updated: PlantActivityRow = {
      ...activity,
      intervalDays: Number(draftInterval),
      nextDueAt: draftNextDue,
      lastCompletedAt: draftLast === "" ? null : draftLast,
    };
    setSaving(true);
    setSaveError(null);
    void props
      .onSave(updated)
      .then(() => setEditing(false))
      .catch(() =>
        setSaveError(
          `Could not save the ${label} changes. ` +
            "Your schedule is unchanged — please try again.",
        ),
      )
      .finally(() => setSaving(false));
  };

  return (
    <Stack direction="column" gap={1}>
      <Stack gap={1.5} wrap justify="space-between">
        <div style={{ flex: 1, minWidth: 160 }}>
          <Typography variant="cardTitle">{label}</Typography>
          <Typography variant="muted">Every {activity.intervalDays} days</Typography>
          {activity.lastCompletedAt !== null ? (
            <Typography variant="muted">
              Last completed: {activity.lastCompletedAt}
            </Typography>
          ) : null}
        </div>
        {!editing ? (
          <Stack gap={1} wrap>
            <StatusPill state={state} label={DUE_STATE_LABEL[state]} />
            <Typography
              color={ACTIVITY_DATE_COLOR[activity.type]}
              dataActivity={activity.type}
            >
              {activity.nextDueAt}
            </Typography>
            <ActivityAction
              type={activity.type}
              label={`Complete ${label} for ${props.title}`}
              onClick={props.onComplete}
              busy={props.busy}
            />
            {props.editable ? (
              <Button
                ariaLabel={`Edit ${label} for ${props.title}`}
                onClick={startEditing}
              >
                Edit
              </Button>
            ) : null}
          </Stack>
        ) : null}
      </Stack>
      {editing ? (
        <Stack direction="column" gap={1}>
          <TextField
            id={`edit-${activity.type}-interval`}
            label="Interval (days)"
            type="number"
            min={1}
            max={365}
            value={draftInterval}
            inputAriaLabel={`${label} entry interval (days)`}
            onChange={setDraftInterval}
          />
          <TextField
            id={`edit-${activity.type}-next-due`}
            label="Next due date"
            value={draftNextDue}
            placeholder="YYYY-MM-DD"
            inputAriaLabel={`${label} entry next due date`}
            onChange={setDraftNextDue}
          />
          <TextField
            id={`edit-${activity.type}-last-completed`}
            label="Last completed date"
            value={draftLast}
            placeholder="YYYY-MM-DD (blank = never)"
            inputAriaLabel={`${label} entry last completed date`}
            onChange={setDraftLast}
          />
          <Stack gap={1} wrap>
            <Button
              variant="primary"
              ariaLabel={`Save ${label} changes`}
              disabled={!formValid || saving}
              onClick={save}
            >
              Save
            </Button>
            <Button
              ariaLabel={`Cancel ${label} edit`}
              disabled={saving}
              onClick={() => setEditing(false)}
            >
              Cancel
            </Button>
          </Stack>
          {!formValid ? (
            <Typography variant="muted">
              Enter a whole-number interval from 1 to 365 and real dates as
              YYYY-MM-DD (last completed may be blank).
            </Typography>
          ) : null}
          {saveError !== null ? (
            <Banner kind="error" role="alert">
              {saveError}
            </Banner>
          ) : null}
        </Stack>
      ) : null}
    </Stack>
  );
}
