/**
 * Reminder sweeps (FR-016, spec Clarifications Q2): single-shot reminders
 * delivered once, when the activity becomes due. Overdue activities are
 * never re-notified; scheduling never depends on this service.
 */
export interface PlantReminderInput {
  /** Stable key: `${plantId}::${activityType}` */
  key: string;
  nextDueAt: string;
  message: string;
}

/** Keys notified during this sweep (already filtered by the rules). */
export function sweepReminders(input: {
  enabled: boolean;
  reminders: PlantReminderInput[];
  today: string;
  /** key -> nextDueAt of the last sweep this key was notified for */
  notified: Map<string, string>;
}): string[] {
  if (!input.enabled) return [];

  const newlyNotified: string[] = [];
  for (const reminder of input.reminders) {
    if (reminder.nextDueAt !== input.today) continue; // single-shot at due time
    if (input.notified.get(reminder.key) === reminder.nextDueAt) continue; // dedupe
    input.notified.set(reminder.key, reminder.nextDueAt);
    newlyNotified.push(reminder.key);
  }
  return newlyNotified;
}

export interface ReminderChannel {
  show(title: string, body: string): void;
}

/** Injectable permission request (tests pass a fake). */
export type PermissionRequester = () => Promise<boolean>;

/** Web Notifications channel. Silent no-op when the platform lacks the
 *  API — scheduling never depends on notifications (spec edge case). */
export const webChannel: ReminderChannel = {
  show(title: string, body: string): void {
    if (!("Notification" in window)) {
      console.warn("Notifications unsupported on this platform.");
      return;
    }
    try {
      new Notification(title, { body, tag: "brunq-reminder" });
    } catch (error: unknown) {
      // Visible in devtools; the in-app overview remains fully functional.
      console.warn("Notification could not be shown:", error);
    }
  },
};

/** Best-effort opt-in request. False = platform lacks the API, permission
 *  denied, or the request failed — the app keeps working either way. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!("Notification" in window)) {
    console.warn("Notifications unsupported on this platform.");
    return false;
  }
  if (window.Notification.permission === "granted") return true;
  if (window.Notification.permission === "denied") return false;
  try {
    const result = await window.Notification.requestPermission();
    return result === "granted";
  } catch (error: unknown) {
    console.warn("Permission request failed:", error);
    return false;
  }
}
