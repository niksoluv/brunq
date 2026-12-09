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
import { Button, Card, EmptyState, StatusPill, Typography } from "../../design";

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
      {GROUPS.map((group) => {
        const groupTasks = tasks.filter((task) => task.group === group);
        if (groupTasks.length === 0) return null;
        return (
          <section key={group} aria-label={DUE_STATE_LABEL[group]}>
            <Typography variant="groupHeading">{DUE_STATE_LABEL[group]}</Typography>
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
    <Card>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div style={{ flex: 1 }}>
          <Typography variant="cardTitle">
            {label} · {plantName}
          </Typography>
          <Typography variant="muted">
            Due {task.activity.nextDueAt} ·{" "}
            {task.activity.lastCompletedAt !== null
              ? `last done ${task.activity.lastCompletedAt}`
              : "never done yet"}
          </Typography>
        </div>
        <StatusPill state={task.group} label={DUE_STATE_LABEL[task.group]} />
        <Button
          onClick={complete}
          ariaLabel={`Complete ${label} for ${plantName}`}
          variant="primary"
        >
          Complete
        </Button>
      </div>
    </Card>
  );
}
