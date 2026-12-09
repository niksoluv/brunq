import { useLiveQuery } from "dexie-react-hooks";
import {
  completeCareActivity,
  plantsRepository,
  type PlantRow,
  type PlantActivityRow,
} from "../../data/repositories";
import { dueState, todayISO } from "../../domain/schedule";
import type { DueState } from "../../domain/schedule";
import { ACTIVITY_LABEL, DUE_STATE_LABEL, plantTitle } from "../shared/labels";
import { EmptyState } from "../shared/EmptyState";

type TaskGroup = "overdue" | "due_today" | "upcoming";

interface PlantTask {
  plant: PlantRow;
  activity: PlantActivityRow;
  group: DueState;
}

const GROUPS: TaskGroup[] = ["overdue", "due_today", "upcoming"];

function collectTasks(plants: PlantRow[], today: string): PlantTask[] {
  const tasks: PlantTask[] = [];
  for (const plant of plants) {
    for (const activity of plant.activities) {
      tasks.push({ plant, activity, group: dueState(activity, today) });
    }
  }
  // Stable, human-friendly ordering inside each group (data-model.md).
  tasks.sort((a, b) => {
    if (a.group !== b.group) {
      return GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group);
    }
    return (
      a.activity.nextDueAt.localeCompare(b.activity.nextDueAt) ||
      plantTitle(a.plant).localeCompare(plantTitle(b.plant)) ||
      a.activity.type.localeCompare(b.activity.type)
    );
  });
  return tasks;
}

/** The daily overview (US2): due-today, overdue, upcoming across all
 *  plants, grouped by date, with one-action completion (FR-005..007). */
export function OverviewScreen(): React.ReactElement {
  const plants = useLiveQuery(
    async () => plantsRepository.list(),
    [],
    undefined,
  );
  if (plants === undefined) return <p className="muted">Loading…</p>;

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
      <h2 className="screen-title">Today</h2>
      {GROUPS.map((group) => {
        const groupTasks = tasks.filter((task) => task.group === group);
        if (groupTasks.length === 0) return null;
        return (
          <section key={group} aria-label={DUE_STATE_LABEL[group]}>
            <h3 className="group-heading">{DUE_STATE_LABEL[group]}</h3>
            {groupTasks.map((task) => (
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

function TaskRow(props: { task: PlantTask; today: string }): React.ReactElement {
  const task = props.task;
  const plantName = plantTitle(task.plant);
  const label = ACTIVITY_LABEL[task.activity.type];
  const complete = (): void => {
    void completeCareActivity({
      plant: task.plant,
      type: task.activity.type,
      completedAt: todayISO(),
    }).catch((error: unknown) => {
      console.error("Completion failed:", error);
    });
  };

  return (
    <div className="card">
      <div className="task-row">
        <div className="grow">
          <h4 className="plant-card-title" style={{ margin: 0 }}>
            {label} · {plantName}
          </h4>
          <p className="muted" style={{ margin: 0 }}>
            Due {task.activity.nextDueAt} ·{" "}
            {task.activity.lastCompletedAt !== null
              ? `last done ${task.activity.lastCompletedAt}`
              : "never done yet"}
          </p>
        </div>
        <span className={`badge badge-${task.group.replace("_", "-")}`}>
          {DUE_STATE_LABEL[task.group]}
        </span>
        <button
          type="button"
          className="btn btn-primary"
          onClick={complete}
          aria-label={`Complete ${label} for ${plantName}`}
        >
          Complete
        </button>
      </div>
    </div>
  );
}
