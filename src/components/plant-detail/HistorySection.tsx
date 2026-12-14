import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { careLogRepository, type CareLogRow } from "../../data/repositories";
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
 * can be re-dated / re-noted or removed. Writes go only through the
 * careLog repository contract; a failed change keeps the pre-edit entry and
 * surfaces a specific message. New completions are still appended by the
 * completion flow.
 */
export function HistorySection(props: {
  plantId: string;
  /** Injectable save seam (defaults to the care-log repository). */
  save?: (row: CareLogRow) => Promise<void>;
  /** Injectable delete seam (defaults to the care-log repository). */
  remove?: (id: string) => Promise<void>;
}): React.ReactElement {
  const save = props.save ?? ((row: CareLogRow) => careLogRepository.update(row));
  const remove = props.remove ?? ((id: string) => careLogRepository.delete(id));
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
        setProblem("Could not delete the history entry. Please try again."),
      )
      .finally(() => {
        setBusy(false);
        setDeleting(null);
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
                  onEdit={() => startEdit(entry)}
                  onDelete={() => setDeleting(entry)}
                />
              ),
            )}
          </Stack>
        </Card>
      )}
      <ConfirmDialog
        open={deleting !== null}
        title="Delete this history entry?"
        message={
          deleting !== null
            ? `Remove the ${ACTIVITY_LABEL[deleting.type]} completion from ${deleting.completedAt}? This cannot be undone.`
            : ""
        }
        confirmLabel="Yes, delete"
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}

function HistoryRow(props: {
  entry: CareLogRow;
  onEdit: () => void;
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
      <Button
        ariaLabel={`Edit ${label} entry from ${entry.completedAt}`}
        onClick={props.onEdit}
      >
        Edit
      </Button>
      <Button
        variant="danger"
        ariaLabel={`Delete ${label} entry from ${entry.completedAt}`}
        onClick={props.onDelete}
      >
        Delete
      </Button>
    </Stack>
  );
}
