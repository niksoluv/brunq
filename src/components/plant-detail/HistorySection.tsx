import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  careLogRepository,
  plantsRepository,
  undoCompletedActivity,
  type CareLogRow,
} from "../../data/repositories";
import { isValidISODate } from "../../domain/schedule";
import { ACTIVITY_LABEL } from "../shared/labels";
import {
  Banner,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Stack,
  StatusPill,
  TextField,
  Typography,
} from "../../design";

/**
 * Per-plant history (US4 / FR-012), now correctable by request: each entry
 * can be re-dated / re-noted, removed, or — 007 UX-07 — undone. Undo and
 * deletion are materially different: undo removes the newest still-synced
 * record AND re-anchors the schedule; deleting a record only removes the
 * log line and explicitly leaves the schedule alone. Writes go only through
 * repository contracts; a failed change keeps the pre-edit entry and
 * surfaces a specific message.
 */
export function HistorySection(props: {
  plantId: string;
  /** Injectable save seam (defaults to the care-log repository). */
  save?: (row: CareLogRow) => Promise<void>;
  /** Injectable delete seam (defaults to the care-log repository). */
  remove?: (id: string) => Promise<void>;
  /** Injectable undo seam (007 UX-07; defaults to the real transaction). */
  undo?: typeof undoCompletedActivity;
}): React.ReactElement {
  const save = props.save ?? ((row: CareLogRow) => careLogRepository.update(row));
  const remove = props.remove ?? ((id: string) => careLogRepository.delete(id));
  const undoCompletion = props.undo ?? undoCompletedActivity;
  // The live schedule decides which records are undoable (the newest one
  // whose date still equals the activity's `lastCompletedAt`).
  const plant = useLiveQuery(
    async () => plantsRepository.get(props.plantId),
    [props.plantId],
    undefined,
  );
  const entries = useLiveQuery(
    async () => careLogRepository.byPlant(props.plantId),
    [props.plantId],
    undefined,
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftDate, setDraftDate] = useState("");
  const [draftNote, setDraftNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<CareLogRow | null>(null);
  const [undoing, setUndoing] = useState<CareLogRow | null>(null);

  /** 007 UX-07 rule: undo is offered only where it is unambiguous — the
   *  newest same-type record whose date still matches the live schedule. */
  function canUndo(entry: CareLogRow, list: CareLogRow[]): boolean {
    const sameType = list.filter((candidate) => candidate.type === entry.type);
    if (sameType[0]?.id !== entry.id) return false;
    if (plant === null || plant === undefined) return false;
    const activity = plant.activities.find(
      (candidate) => candidate.type === entry.type,
    );
    return activity !== undefined && activity.lastCompletedAt === entry.completedAt;
  }

  const startEdit = (entry: CareLogRow): void => {
    setDraftDate(entry.completedAt);
    setDraftNote(entry.note ?? "");
    setProblem(null);
    setEditingId(entry.id);
  };

  const saveEdit = (entry: CareLogRow): void => {
    if (!isValidISODate(draftDate) || busy) return;
    const updated: CareLogRow = {
      id: entry.id,
      plantId: entry.plantId,
      type: entry.type,
      completedAt: draftDate,
    };
    if (draftNote.trim().length > 0) updated.note = draftNote.trim();
    setBusy(true);
    setProblem(null);
    void save(updated)
      .then(() => setEditingId(null))
      .catch(() =>
        setProblem("Could not save the history change. Please try again."),
      )
      .finally(() => setBusy(false));
  };

  const confirmDelete = (): void => {
    const target = deleting;
    if (target === null || busy) return;
    setBusy(true);
    setProblem(null);
    void remove(target.id)
      .catch(() =>
        setProblem("Could not delete the history record. Please try again."),
      )
      .finally(() => {
        setBusy(false);
        setDeleting(null);
      });
  };

  const confirmUndo = (): void => {
    const target = undoing;
    if (target === null || busy) return;
    const source = plant;
    if (source === undefined || source === null) return;
    setBusy(true);
    setProblem(null);
    void undoCompletion({
      plantId: props.plantId,
      type: target.type,
      addedAt: source.addedAt,
    })
      .then(() => setUndoing(null))
      .catch(() =>
        setProblem(
          "Could not undo the completion. Its record is kept — please try again.",
        ),
      )
      .finally(() => {
        setBusy(false);
        setUndoing(null);
      });
  };

  return (
    <section aria-label="Care history">
      <Typography variant="groupHeading">History</Typography>
      {problem !== null ? (
        <Banner kind="error" role="alert">
          {problem}
        </Banner>
      ) : null}
      {entries === undefined ? (
        <Typography variant="muted">Loading history…</Typography>
      ) : entries.length === 0 ? (
        <EmptyState message="No care recorded yet." detail="Completed tasks from the overview appear here." />
      ) : (
        <Card>
          <Stack direction="column" gap={0.5} divider>
            {entries.map((entry) =>
              editingId === entry.id ? (
                <Stack key={entry.id} direction="column" gap={1}>
                  <TextField
                    id={`history-date-${entry.id}`}
                    label="Completion date"
                    value={draftDate}
                    placeholder="YYYY-MM-DD"
                    inputAriaLabel="Completion date"
                    onChange={setDraftDate}
                  />
                  <TextField
                    id={`history-note-${entry.id}`}
                    label="Note"
                    value={draftNote}
                    maxLength={500}
                    inputAriaLabel="Note"
                    onChange={setDraftNote}
                  />
                  <Stack gap={1} wrap>
                    <Button
                      variant="primary"
                      ariaLabel="Save history entry"
                      disabled={!isValidISODate(draftDate) || busy}
                      onClick={() => saveEdit(entry)}
                    >
                      Save
                    </Button>
                    <Button
                      ariaLabel="Cancel history edit"
                      disabled={busy}
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </Button>
                  </Stack>
                </Stack>
              ) : (
                <HistoryRow
                  key={entry.id}
                  entry={entry}
                  canUndo={entries === undefined ? false : canUndo(entry, entries)}
                  busy={busy}
                  onEdit={() => startEdit(entry)}
                  onUndo={() => setUndoing(entry)}
                  onDelete={() => setDeleting(entry)}
                />
              ),
            )}
          </Stack>
        </Card>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this history record?"
        message={
          deleting !== null
            ? `Delete the ${ACTIVITY_LABEL[deleting.type]} record from ${deleting.completedAt}? This cannot be undone and does not change the current schedule.`
            : ""
        }
        confirmLabel="Yes, delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
      <ConfirmDialog
        open={undoing !== null}
        tone="primary"
        title="Undo this completion?"
        message={
          undoing !== null ? (
            <>
              {`Undo this ${ACTIVITY_LABEL[undoing.type].toLowerCase()}? The record is removed from history and the schedule moves back to the previous state.`}
              {undoing.note !== undefined
                ? ` The note "${undoing.note}" is deleted too.`
                : null}
            </>
          ) : (
            ""
          )
        }
        confirmLabel="Yes, undo"
        onConfirm={confirmUndo}
        onCancel={() => setUndoing(null)}
      />
    </section>
  );
}

function HistoryRow(props: {
  entry: CareLogRow;
  canUndo: boolean;
  busy: boolean;
  onEdit: () => void;
  onUndo: () => void;
  onDelete: () => void;
}): React.ReactElement {
  const entry = props.entry;
  const label = ACTIVITY_LABEL[entry.type];
  return (
    <Stack gap={1.5} baseline>
      <StatusPill state="upcoming" label={label} />
      <span style={{ flex: 1 }}>{entry.completedAt}</span>
      {entry.note !== undefined ? (
        <Typography variant="muted">{entry.note}</Typography>
      ) : null}
      {props.canUndo ? (
        <Button
          ariaLabel={`Undo ${label} completion from ${entry.completedAt}`}
          disabled={props.busy}
          onClick={props.onUndo}
        >
          Undo
        </Button>
      ) : null}
      <Button
        ariaLabel={`Edit ${label} entry from ${entry.completedAt}`}
        onClick={props.onEdit}
      >
        Edit
      </Button>
      <Button
        variant="danger"
        ariaLabel={`Delete ${label} record from ${entry.completedAt}`}
        onClick={props.onDelete}
      >
        Delete
      </Button>
    </Stack>
  );
}
