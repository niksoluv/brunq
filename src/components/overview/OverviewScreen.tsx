import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { format, addDays, parseISO } from "date-fns";
import {
  completeCareActivity,
  plantsRepository,
  type PlantRow,
  type PlantActivityRow,
} from "../../data/repositories";
import { dueState, todayISO, type DueState } from "../../domain/schedule";
import { ACTIVITY_LABEL, DUE_STATE_LABEL, plantTitle } from "../shared/labels";
import { Button, Card, EmptyState, StatusPill, Typography } from "../../design";

/**
 * The daily decision surface (US2, redesigned by 007 / UX-02 + UX-08):
 * attention levels in urgency order
 *   Overdue → Due today → Next 7 days → Later (collapsed) → Completed today.
 * Distant tasks (beyond the 7-day horizon) stay accessible behind "Later"
 * instead of diluting the urgent list; an activity completed today moves to
 * "Completed today" (with its next-due date as secondary text) and never
 * re-enters the action list on the same day.
 */
const HORIZON_DAYS = 7;

/** Display headings for the Today sections; status pills keep the
 *  DUE_STATE_LABEL wording, headings carry the horizon (007 UX-02). */
const SECTION_LABEL = {
  overdue: DUE_STATE_LABEL.overdue,
  due_today: DUE_STATE_LABEL.due_today,
  next7: "Next 7 days",
  later: "Later",
  done_today: "Completed today",
} as const;

type SectionName = keyof typeof SECTION_LABEL;

interface PlantTask {
  plant: PlantRow;
  activity: PlantActivityRow;
  /** The section the task renders in (007 horizon model). */
  section: SectionName;
}

/** Sort order of the rendered sections (urgency first, done last). */
const SECTION_ORDER: SectionName[] = [
  "overdue",
  "due_today",
  "next7",
  "later",
  "done_today",
];

function collectTasks(plants: PlantRow[], today: string): PlantTask[] {
  const horizon = format(
    addDays(parseISO(`${today}T12:00:00`), HORIZON_DAYS),
    "yyyy-MM-dd",
  );
  const tasks: PlantTask[] = [];
  for (const plant of plants) {
    for (const activity of plant.activities) {
      if (activity.lastCompletedAt === today) {
        // Completed today: confirmed progress, not an action (007 UX-02).
        tasks.push({ plant, activity, section: "done_today" });
        continue;
      }
      const group: DueState = dueState(activity, today);
      // Only the horizon split changes the key; overdue/due_today carry over.
      tasks.push({
        plant,
        activity,
        section:
          group !== "upcoming"
            ? group
            : activity.nextDueAt > horizon
              ? "later"
              : "next7",
      });
    }
  }
  // Stable, human-friendly ordering inside each section (data-model.md).
  const rank = new Map<SectionName, number>(
    SECTION_ORDER.map((name, index) => [name, index]),
  );
  tasks.sort((a, b) => {
    if (a.section !== b.section) {
      return rank.get(a.section)! - rank.get(b.section)!;
    }
    return (
      a.activity.nextDueAt.localeCompare(b.activity.nextDueAt) ||
      plantTitle(a.plant).localeCompare(plantTitle(b.plant)) ||
      a.activity.type.localeCompare(b.activity.type)
    );
  });
  return tasks;
}

export function OverviewScreen(): React.ReactElement {
  const plants = useLiveQuery(
    async () => plantsRepository.list(),
    [],
    undefined,
  );
  if (plants === undefined) {
    return <Typography variant="muted">Loading…</Typography>;
  }

  const today = todayISO();
  const tasks = collectTasks(plants, today);
  if (tasks.length === 0) {
    return (
      <EmptyState
        message="Nothing due right now."
        detail="Add a plant and the app will schedule its care."
      />
    );
  }

  return (
    <>
      <Typography variant="screenTitle">Today</Typography>
      {SECTION_ORDER.map((section) => {
        const sectionTasks = tasks.filter((task) => task.section === section);
        if (sectionTasks.length === 0) return null;
        if (section === "later") {
          // Distant tasks stay reachable but out of the default list (007).
          return (
            <section key={section} aria-label={SECTION_LABEL.later}>
              <details>
                <summary>
                  {SECTION_LABEL.later} ({sectionTasks.length})
                </summary>
                {sectionTasks.map((task) => (
                  <TaskRow
                    key={`${task.plant.id}::${task.activity.type}`}
                    task={task}
                    today={today}
                  />
                ))}
              </details>
            </section>
          );
        }
        return (
          <section key={section} aria-label={SECTION_LABEL[section]}>
            <Typography variant="groupHeading">{SECTION_LABEL[section]}</Typography>
            {sectionTasks.map((task) => (
              <TaskRow
                key={`${task.plant.id}::${task.activity.type}`}
                task={task}
                today={today}
              />
            ))}
          </section>
        );
      })}
    </>
  );
}

/** Per-row work state (007 UX-06): the Complete control turns into a busy
 *  state while the write is in flight and never lets a failure disappear
 *  into the console; the error message with retry stays in the row. */
type RowStatus = { state: "idle" } | { state: "busy" } | { state: "error" };

function TaskRow(props: { task: PlantTask; today: string }): React.ReactElement {
  const done = props.task.section === "done_today";
  // A failed row must re-run from fresh state; the success path simply
  // unmounts this row via the live query.
  const [status, setStatus] = useState<RowStatus>({ state: "idle" });
  const task = props.task;
  const plantName = plantTitle(task.plant);
  const label = ACTIVITY_LABEL[task.activity.type];
  const complete = (): void => {
    if (status.state === "busy") return; // one in-flight write per row
    setStatus({ state: "busy" });
    void completeCareActivity({
      plant: task.plant,
      type: task.activity.type,
      completedAt: todayISO(),
    })
      .then(() => setStatus({ state: "idle" }))
      .catch((error: unknown) => {
        console.error("Completion failed:", error);
        setStatus({ state: "error" });
      });
  };

  if (done) {
    return (
      <Card>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 180 }}>
            <Typography variant="cardTitle">
              {label} · {plantName}
            </Typography>
            <div style={{ whiteSpace: "nowrap" }}>
              <Typography variant="muted">
                Next due {task.activity.nextDueAt}
              </Typography>
            </div>
          </div>
          <StatusPill state="upcoming" label="Done" />
        </div>
      </Card>
    );
  }

  return (
    <Card>
      {/* 007 UX-08: two scan rows — identity first, then status/date/action. */}
      <Typography variant="cardTitle">
        {label} · {plantName}
      </Typography>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <StatusPill
          state={props.task.section as DueState}
          label={
            props.task.section === "later"
              ? DUE_STATE_LABEL.upcoming
              : DUE_STATE_LABEL[props.task.section as DueState]
          }
        />
        <div style={{ whiteSpace: "nowrap" }}>
          <Typography variant="muted">
            Due {task.activity.nextDueAt}
          </Typography>
        </div>
        <Button
          onClick={complete}
          disabled={status.state === "busy"}
          ariaLabel={`Complete ${label} for ${plantName}`}
          variant="primary"
        >
          {status.state === "busy" ? "Completing…" : "Complete"}
        </Button>
      </div>
      {status.state === "error" ? (
        <Typography>
          Recording the completion failed — try again.
        </Typography>
      ) : null}
    </Card>
  );
}
