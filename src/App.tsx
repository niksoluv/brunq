import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useHashRoute, type Route } from "./router";
import { Layout, Banner, DeviceNotice } from "./design";
import {
  ensureSeeded,
  plantsRepository,
  settingsRepository,
} from "./data/repositories";
import { AddPlantScreen } from "./components/add-plant/AddPlantScreen";
import { PlantListScreen } from "./components/plant-list/PlantListScreen";
import { PlantDetailScreen } from "./components/plant-detail/PlantDetailScreen";
import { OverviewScreen } from "./components/overview/OverviewScreen";
import { SettingsScreen } from "./components/settings/SettingsScreen";
import {
  sweepReminders,
  webChannel,
  type PlantReminderInput,
} from "./services/reminders";
import { todayISO } from "./domain/schedule";
import { ACTIVITY_LABEL, plantTitle } from "./components/shared/labels";

/** Invisible US2 reminder sweep: opt-in, single-shot, due-time only. */
function ReminderRunner(): null {
  const settings = useLiveQuery(
    async () => settingsRepository.observe(),
    [],
    undefined,
  );
  const plants = useLiveQuery(async () => plantsRepository.list(), [], undefined);
  const notifiedRef = useRef(new Map<string, string>());

  const reminders = useMemo((): PlantReminderInput[] => {
    if (plants === undefined) return [];
    const inputs: PlantReminderInput[] = [];
    for (const plant of plants) {
      for (const activity of plant.activities) {
        inputs.push({
          key: `${plant.id}::${activity.type}`,
          nextDueAt: activity.nextDueAt,
          message: `${ACTIVITY_LABEL[activity.type]} ${plantTitle(plant)}`,
        });
      }
    }
    return inputs;
  }, [plants]);

  const enabled = settings?.notificationsEnabled === true;

  useEffect(() => {
    if (plants === undefined || settings === undefined) return;
    const run = (): void => {
      const newKeys = sweepReminders({
        enabled,
        reminders,
        today: todayISO(),
        notified: notifiedRef.current,
      });
      for (const key of newKeys) {
        const reminder = reminders.find((candidate) => candidate.key === key);
        if (reminder !== undefined) {
          webChannel.show(
            reminder.message,
            "Open brunq to take care of your plants.",
          );
        }
      }
    };
    run();
    const timer = window.setInterval(run, 60_000);
    return (): void => window.clearInterval(timer);
  }, [enabled, reminders, plants, settings]);

  return null;
}

function Screen(
  route: Route,
  seedError: string | null,
): React.ReactElement {
  if (seedError !== null) {
    return <Banner kind="error">Could not start the app: {seedError}</Banner>;
  }
  switch (route.name) {
    case "overview":
      return (
        <>
          <DeviceNotice />
          <OverviewScreen />
        </>
      );
    case "plants":
      return <PlantListScreen />;
    case "add":
      return <AddPlantScreen />;
    case "plant":
      return <PlantDetailScreen plantId={route.plantId} />;
    case "settings":
      return <SettingsScreen />;
  }
}

export default function App(): React.ReactElement {
  const route = useHashRoute();
  const [seedError, setSeedError] = useState<string | null>(null);

  useEffect(() => {
    void ensureSeeded().catch((error: unknown) => {
      console.error("Seeding failed:", error);
      setSeedError(error instanceof Error ? error.message : String(error));
    });
  }, []);

  // 007 UX-12: plant detail belongs to the collection — My plants is the
  // logical parent and must carry the active cue, not Today.
  const activeNav =
    route.name === "add"
      ? "Add plant"
      : route.name === "settings"
        ? "Settings"
        : route.name === "plants" || route.name === "plant"
          ? "Plants"
          : "Today";

  return (
    <Layout active={activeNav}>
      {Screen(route, seedError)}
      <ReminderRunner />
    </Layout>
  );
}
