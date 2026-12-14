import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { SettingsScreen } from "../../src/components/settings/SettingsScreen";
import { db } from "../../src/data/repositories";

const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const existingPlant = {
  id: "existing-plant",
  speciesId: null,
  addedAt: "2026-12-01",
  activities: [
    {
      type: "watering" as const,
      intervalDays: 14,
      lastCompletedAt: null,
      nextDueAt: "2026-12-15",
    },
  ],
};

beforeEach(async () => {
  await db.plants.clear();
  await db.careLog.clear();
  await db.plants.put(existingPlant);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function chooseFile(file: File): void {
  fireEvent.change(screen.getByLabelText("Restore from backup file"), {
    target: { files: [file] },
  });
}

describe("Settings backup security", () => {
  it("rejects an oversized file before reading, confirmation, or mutation", async () => {
    const file = new File(["{}"], "oversized.json", { type: "application/json" });
    Object.defineProperty(file, "size", { value: MAX_BACKUP_BYTES + 1 });
    const text = vi.fn(() => Promise.resolve("{}"));
    Object.defineProperty(file, "text", { value: text });

    render(<SettingsScreen />);
    chooseFile(file);

    expect(await screen.findByText(/Backup not accepted:.*10 MiB/i)).toBeVisible();
    expect(text).not.toHaveBeenCalled();
    expect(screen.queryByTestId("confirm-dialog")).not.toBeInTheDocument();
    expect(await db.plants.toArray()).toEqual([existingPlant]);
  });

  it("does not expose raw file-read errors in the UI or application logs", async () => {
    const sentinel = "private-read-error-sentinel";
    const file = new File(["{}"], "unreadable.json", { type: "application/json" });
    const readError = vi.fn(() => Promise.reject(new Error(sentinel)));
    Object.defineProperty(file, "text", { value: readError });
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});

    render(<SettingsScreen />);
    chooseFile(file);

    expect(
      await screen.findByText("Backup not accepted: the file could not be read."),
    ).toBeVisible();
    expect(screen.queryByText(new RegExp(sentinel))).not.toBeInTheDocument();
    expect(
      errors.mock.calls.some((call) =>
        call.some((part) => String(part).includes(sentinel)),
      ),
    ).toBe(false);
    expect(errors).toHaveBeenCalledWith("Backup file could not be read.");
    expect(await db.plants.toArray()).toEqual([existingPlant]);
  });

  it("accepts a valid file at the byte-limit boundary", async () => {
    const backup = JSON.stringify({
      format: "brunq2.0-backup",
      version: 1,
      exportedAt: "2026-12-08T10:00:00.000Z",
      plants: [],
    });
    const file = new File([backup], "valid.json", { type: "application/json" });
    Object.defineProperty(file, "size", { value: MAX_BACKUP_BYTES });
    const text = vi.fn(() => Promise.resolve(backup));
    Object.defineProperty(file, "text", { value: text });

    render(<SettingsScreen />);
    chooseFile(file);

    expect(await screen.findByTestId("confirm-dialog")).toBeVisible();
    expect(screen.getByText("Restore from backup?")).toBeVisible();
    expect(text).toHaveBeenCalledTimes(1);
    expect(await db.plants.toArray()).toEqual([existingPlant]);
  });
});
