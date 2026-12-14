import { describe, expect, it } from "vitest";
import {
  adjustActivity,
  anchorOf,
  completeActivity,
  createCarePlan,
  dueState,
  isValidISODate,
  nextDueAt,
  type ActivityState,
  type Adjustment,
  type SpeciesBaseline,
} from "../../src/domain/schedule";

const fullBaseline: SpeciesBaseline = {
  speciesId: "monstera-deliciosa",
  wateringIntervalDays: 7,
  fertilizingIntervalDays: 30,
  repottingIntervalDays: 540,
  humidityCare: "pebble_tray",
};

const sparseBaseline: SpeciesBaseline = {
  speciesId: "dracaena-trifasciata",
  wateringIntervalDays: 21,
  humidityCare: "none",
};

describe("nextDueAt (domain contract §2)", () => {
  it("adds calendar days to the anchor", () => {
    expect(nextDueAt("2026-12-01", 7)).toBe("2026-12-08");
  });

  it("crosses month and year boundaries by calendar days", () => {
    expect(nextDueAt("2026-12-31", 4)).toBe("2027-01-04");
  });

  it("stays stable across a DST start boundary (local calendar days)", () => {
    // US DST begins 2026-03-08; anchor on 2026-03-07.
    expect(nextDueAt("2026-03-07", 1)).toBe("2026-03-08");
    expect(nextDueAt("2026-03-08", 1)).toBe("2026-03-09");
  });
});

describe("anchorOf (domain contract §3)", () => {
  it("prefers the last completion date when present", () => {
    expect(anchorOf({ lastCompletedAt: "2026-12-05" }, "2026-11-01")).toBe("2026-12-05");
  });

  it("falls back to the plant's added date", () => {
    expect(anchorOf({ lastCompletedAt: null }, "2026-11-01")).toBe("2026-11-01");
  });
});

describe("dueState (domain contract §4)", () => {
  const base: ActivityState = {
    type: "watering",
    intervalDays: 7,
    lastCompletedAt: null,
    nextDueAt: "2026-12-08",
  };

  it("marks past-due as overdue", () => {
    expect(dueState(base, "2026-12-09")).toBe("overdue");
  });

  it("marks equality as due_today, not overdue", () => {
    expect(dueState(base, "2026-12-08")).toBe("due_today");
  });

  it("marks future dates as upcoming", () => {
    expect(dueState(base, "2026-12-07")).toBe("upcoming");
  });
});

describe("createCarePlan (domain contract §1)", () => {
  it("derives watering, fertilizing, repotting and humidity from a full baseline", () => {
    const addedAt = "2026-12-01";
    const plan = createCarePlan(fullBaseline, [], addedAt);
    const types = plan.map((a) => a.type).sort();
    expect(types).toEqual(["fertilizing", "humidity", "repotting", "watering"]);
    const watering = plan.find((a) => a.type === "watering")!;
    expect(watering.intervalDays).toBe(7);
    expect(watering.lastCompletedAt).toBeNull();
    expect(watering.nextDueAt).toBe("2026-12-08"); // addedAt + 7
    expect(plan.find((a) => a.type === "repotting")!.nextDueAt).toBe(
      nextDueAt(addedAt, 540),
    );
    // pebble_tray humidity maps to a fixed 7-day interval (contract)
    expect(plan.find((a) => a.type === "humidity")!.intervalDays).toBe(7);
  });

  it("produces only watering when the baseline offers nothing else", () => {
    const plan = createCarePlan(
      { speciesId: "x", wateringIntervalDays: 21, humidityCare: "none" },
      [],
      "2026-12-01",
    );
    expect(plan.map((a) => a.type)).toEqual(["watering"]);
    expect(plan[0].intervalDays).toBe(21);
  });

  it("applies manual adjustments as the effective interval", () => {
    const adjustments: Adjustment[] = [{ type: "watering", intervalDays: 3 }];
    const plan = createCarePlan(fullBaseline, adjustments, "2026-12-01");
    expect(plan.find((a) => a.type === "watering")!.intervalDays).toBe(3);
  });

  it("honors adjustments for activity types the baseline does not list", () => {
    const adjustments: Adjustment[] = [{ type: "fertilizing", intervalDays: 14 }];
    const plan = createCarePlan(sparseBaseline, adjustments, "2026-12-01");
    expect(plan.find((a) => a.type === "fertilizing")!.intervalDays).toBe(14);
  });

  it("adds a humidity activity when the baseline humidityCare is none but an adjustment exists", () => {
    const adjustments: Adjustment[] = [{ type: "humidity", intervalDays: 7 }];
    const plan = createCarePlan(sparseBaseline, adjustments, "2026-12-01");
    expect(plan.find((a) => a.type === "humidity")).toBeDefined();
  });
});

describe("completeActivity (domain contract §5)", () => {
  const state: ActivityState = {
    type: "watering",
    intervalDays: 7,
    lastCompletedAt: null,
    nextDueAt: "2026-12-08",
  };

  it("re-anchors the schedule on the completion date", () => {
    const done = completeActivity(state, "2026-12-10");
    expect(done.lastCompletedAt).toBe("2026-12-10");
    expect(done.nextDueAt).toBe("2026-12-17");
  });

  it("supports completing early — next due follows the actual completion", () => {
    const done = completeActivity(state, "2026-12-01");
    expect(done.nextDueAt).toBe("2026-12-08"); // 2026-12-01 + 7
  });

  it("does not mutate the input state", () => {
    completeActivity(state, "2026-12-10");
    expect(state.lastCompletedAt).toBeNull();
    expect(state.nextDueAt).toBe("2026-12-08");
  });
});

describe("adjustActivity (domain contract §6)", () => {
  const done: ActivityState = {
    type: "watering",
    intervalDays: 7,
    lastCompletedAt: "2026-12-05",
    nextDueAt: "2026-12-12",
  };

  it("recomputes future due from the same completion anchor (history untouched)", () => {
    const adjusted = adjustActivity(done, 10, "2026-11-01");
    expect(adjusted.intervalDays).toBe(10);
    expect(adjusted.nextDueAt).toBe("2026-12-15"); // anchor 2026-12-05 + 10
    expect(adjusted.lastCompletedAt).toBe("2026-12-05");
  });

  it("uses the plant's added date as the anchor when never completed", () => {
    const fresh: ActivityState = {
      type: "watering",
      intervalDays: 7,
      lastCompletedAt: null,
      nextDueAt: "2026-12-08",
    };
    const adjusted = adjustActivity(fresh, 14, "2026-12-01");
    expect(adjusted.nextDueAt).toBe("2026-12-15"); // addedAt 2026-12-01 + 14
    expect(adjusted.lastCompletedAt).toBeNull();
  });

  it("may produce an (honest) overdue date when shortened", () => {
    const adjusted = adjustActivity(done, 1, "2026-01-01");
    expect(adjusted.nextDueAt).toBe("2026-12-06"); // anchor + 1
    expect(adjusted.nextDueAt < "2026-12-08").toBe(true);
  });
});

/**
 * 007 UX-07: undo restores the state "as if the latest completion never
 * happened", re-anchored on the previous completion (or the plant's start)
 * with the CURRENT interval. Imported dynamically here so the RED run of
 * the missing export fails only these cases.
 */
describe("undoCompleteActivity (007 UX-07)", () => {
  const undone: ActivityState = {
    type: "watering",
    intervalDays: 7,
    lastCompletedAt: "2026-12-10",
    nextDueAt: "2026-12-17",
  };

  it("restores the previous completion as the anchor", async () => {
    const { undoCompleteActivity } = await import("../../src/domain/schedule");
    const restored = undoCompleteActivity(undone, "2026-12-05", "2026-11-01");
    expect(restored.lastCompletedAt).toBe("2026-12-05");
    expect(restored.nextDueAt).toBe("2026-12-12"); // 2026-12-05 + 7
  });

  it("falls back to the plant's start date when nothing was completed before", async () => {
    const { undoCompleteActivity } = await import("../../src/domain/schedule");
    const restored = undoCompleteActivity(undone, null, "2026-12-01");
    expect(restored.lastCompletedAt).toBeNull();
    expect(restored.nextDueAt).toBe("2026-12-08"); // addedAt 2026-12-01 + 7
  });

  it("recomputes the future from the CURRENT interval, not the undone one", async () => {
    const { undoCompleteActivity } = await import("../../src/domain/schedule");
    const adjusted = { ...undone, intervalDays: 10 };
    const restored = undoCompleteActivity(
      adjusted,
      "2026-12-05",
      "2026-11-01",
    );
    expect(restored.intervalDays).toBe(10);
    expect(restored.nextDueAt).toBe("2026-12-15"); // 2026-12-05 + current 10
  });

  it("does not mutate the input state", async () => {
    const { undoCompleteActivity } = await import("../../src/domain/schedule");
    undoCompleteActivity(undone, null, "2026-12-01");
    expect(undone.lastCompletedAt).toBe("2026-12-10");
    expect(undone.nextDueAt).toBe("2026-12-17");
  });
});

/**
 * 007 UX-13: the collection-card activity — the plant's most urgent task.
 * Dynamic import so the RED run fails only these cases.
 */
describe("mostUrgentActivity (007 UX-13)", () => {
  it("picks the earliest next-due across types (an earlier overdue beats today)", async () => {
    const { mostUrgentActivity } = await import("../../src/domain/schedule");
    const winner = mostUrgentActivity([
      { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-20" },
      { type: "repotting", intervalDays: 540, lastCompletedAt: null, nextDueAt: "2026-12-10" },
    ]);
    expect(winner?.type).toBe("repotting");
  });

  it("prefers an overdue task over one merely due today", async () => {
    const { mostUrgentActivity } = await import("../../src/domain/schedule");
    const winner = mostUrgentActivity([
      { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-14" },
      { type: "fertilizing", intervalDays: 30, lastCompletedAt: null, nextDueAt: "2026-12-12" },
    ]);
    expect(winner?.type).toBe("fertilizing");
  });

  it("breaks same-date ties by stable type order", async () => {
    const { mostUrgentActivity } = await import("../../src/domain/schedule");
    const winner = mostUrgentActivity([
      { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-14" },
      { type: "fertilizing", intervalDays: 30, lastCompletedAt: null, nextDueAt: "2026-12-14" },
    ]);
    expect(winner?.type).toBe("fertilizing");
  });

  it("returns null for an empty schedule", async () => {
    const { mostUrgentActivity } = await import("../../src/domain/schedule");
    expect(mostUrgentActivity([])).toBeNull();
  });
});

describe("isValidISODate (entry editing validation)", () => {
  it("accepts real calendar dates in YYYY-MM-DD form", () => {
    expect(isValidISODate("2026-12-10")).toBe(true);
    expect(isValidISODate("2024-02-29")).toBe(true);
    expect(isValidISODate("2026-01-01")).toBe(true);
  });

  it("rejects malformed or impossible dates", () => {
    expect(isValidISODate("")).toBe(false);
    expect(isValidISODate("2026-12-1")).toBe(false);
    expect(isValidISODate("26-12-01")).toBe(false);
    expect(isValidISODate("2026-13-01")).toBe(false);
    expect(isValidISODate("2026-02-30")).toBe(false);
    expect(isValidISODate("not-a-date")).toBe(false);
  });
});
