import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  db,
  settingsRepository,
} from "../../src/data/repositories";
import {
  requestNotificationPermission,
  sweepReminders,
  type PlantReminderInput,
} from "../../src/services/reminders";
import { SettingsScreen } from "../../src/components/settings/SettingsScreen";
import { todayISO } from "../../src/domain/schedule";

async function freshDb(): Promise<void> {
  await db.settings.clear();
}

beforeEach(async () => {
  await freshDb();
});

function dueToday(key: string, message: string): PlantReminderInput {
  return { key, nextDueAt: todayISO(), message };
}

describe("sweepReminders (FR-016, spec Clarifications Q2)", () => {
  it("sends one reminder when an activity becomes due, per key", () => {
    const notified = new Map<string, string>();
    const first = sweepReminders({
      enabled: true,
      reminders: [dueToday("p1::watering", "Water Fern A")],
      today: todayISO(),
      notified,
    });
    expect(first).toEqual(["p1::watering"]);
  });

  it("deduplicates: the same due activity is notified exactly once", () => {
    const notified = new Map<string, string>();
    const reminder = dueToday("p1::watering", "Water Fern A");
    const today = todayISO();
    sweepReminders({ enabled: true, reminders: [reminder], today, notified });
    const second = sweepReminders({ enabled: true, reminders: [reminder], today, notified });
    expect(second).toEqual([]);
  });

  it("sends nothing while an activity is overdue (single-shot at due time)", () => {
    const notified = new Map<string, string>();
    const result = sweepReminders({
      enabled: true,
      reminders: [{ key: "p1::watering", nextDueAt: "2020-01-01", message: "Water Fern A" }],
      today: todayISO(),
      notified,
    });
    expect(result).toEqual([]);
  });

  it("sends nothing for upcoming activities", () => {
    const notified = new Map<string, string>();
    const result = sweepReminders({
      enabled: true,
      reminders: [{ key: "p1::watering", nextDueAt: "2099-01-01", message: "Water Fern A" }],
      today: todayISO(),
      notified,
    });
    expect(result).toEqual([]);
  });

  it("honors the opt-in: disabled reminders send nothing even when due", () => {
    const notified = new Map<string, string>();
    const result = sweepReminders({
      enabled: false,
      reminders: [dueToday("p1::watering", "Water Fern A")],
      today: todayISO(),
      notified,
    });
    expect(result).toEqual([]);
  });

  it("re-arms when the next due date changes (new occurrence)", () => {
    const notified = new Map<string, string>();
    const today = todayISO();
    sweepReminders({
      enabled: true,
      reminders: [dueToday("p1::watering", "Water Fern A")],
      today,
      notified,
    });
    const nextOccurrence: PlantReminderInput = {
      key: "p1::watering",
      nextDueAt: "2099-01-02",
      message: "Water Fern A",
    };
    const reNotified = sweepReminders({
      enabled: true,
      reminders: [nextOccurrence],
      today: "2099-01-02",
      notified,
    });
    expect(reNotified).toEqual(["p1::watering"]);
  });
});

describe("permission & settings gate (FR-016)", () => {
  it("reports permission unavailable when the platform lacks notifications (jsdom)", async () => {
    expect(await requestNotificationPermission()).toBe(false);
  });

  it("settings default to reminders off (explicit opt-in)", async () => {
    const settings = await settingsRepository.get();
    expect(settings.notificationsEnabled).toBe(false);
  });

  it("settings screen: enabling without permission shows a visible warning and stays off", async () => {
    render(<SettingsScreen />);
    const user = userEvent.setup();
    const toggle = await screen.findByRole("checkbox", { name: /reminders/i });
    expect(toggle).not.toBeChecked();
    await user.click(toggle);
    await screen.findByText(/unavailable|denied/i);
    const saved = await settingsRepository.get();
    expect(saved.notificationsEnabled).toBe(false);
  });

  it("settings screen: reminder setting persists when granted (fake channel)", async () => {
    render(
      <SettingsScreen
        permissionRequest={async () => true}
      />,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByRole("checkbox", { name: /reminders/i }));
    const saved = await settingsRepository.get();
    expect(saved.notificationsEnabled).toBe(true);
  });
});
