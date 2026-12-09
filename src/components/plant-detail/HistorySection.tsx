import { useLiveQuery } from "dexie-react-hooks";
import { careLogRepository, type CareLogRow } from "../../data/repositories";
import { ACTIVITY_LABEL } from "../shared/labels";
import { EmptyState } from "../shared/EmptyState";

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
      <h3 className="group-heading">History</h3>
      {entries === undefined ? (
        <p className="muted">Loading history…</p>
      ) : entries.length === 0 ? (
        <EmptyState message="No care recorded yet." detail="Completed tasks from the overview appear here." />
      ) : (
        <div className="card">
          {entries.map((entry) => (
            <HistoryRow key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </section>
  );
}

function HistoryRow(props: { entry: CareLogRow }): React.ReactElement {
  const entry = props.entry;
  return (
    <div className="history-item">
      <span className="badge badge-upcoming">{ACTIVITY_LABEL[entry.type]}</span>
      <span className="grow">{entry.completedAt}</span>
      {entry.note !== undefined ? <span className="muted">{entry.note}</span> : null}
    </div>
  );
}
