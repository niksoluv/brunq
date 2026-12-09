import { useLiveQuery } from "dexie-react-hooks";
import { careLogRepository, type CareLogRow } from "../../data/repositories";
import { ACTIVITY_LABEL } from "../shared/labels";
import { Card, EmptyState, Stack, StatusPill, Typography } from "../../design";

/** Immutable history (US4 / FR-012): insert-only entries, no edit affordances. */
export function HistorySection(props: {
  plantId: string;
}): React.ReactElement {
  const entries = useLiveQuery(
    async () => careLogRepository.byPlant(props.plantId),
    [props.plantId],
    undefined,
  );

  return (
    <section aria-label="Care history">
      <Typography variant="groupHeading">History</Typography>
      {entries === undefined ? (
        <Typography variant="muted">Loading history…</Typography>
      ) : entries.length === 0 ? (
        <EmptyState message="No care recorded yet." detail="Completed tasks from the overview appear here." />
      ) : (
        <Card>
          <Stack direction="column" gap={0.5} divider>
            {entries.map((entry) => (
              <HistoryRow key={entry.id} entry={entry} />
            ))}
          </Stack>
        </Card>
      )}
    </section>
  );
}

function HistoryRow(props: { entry: CareLogRow }): React.ReactElement {
  const entry = props.entry;
  return (
    <Stack gap={1.5} baseline>
      <StatusPill state="upcoming" label={ACTIVITY_LABEL[entry.type]} />
      <span style={{ flex: 1 }}>{entry.completedAt}</span>
      {entry.note !== undefined ? (
        <Typography variant="muted">{entry.note}</Typography>
      ) : null}
    </Stack>
  );
}
