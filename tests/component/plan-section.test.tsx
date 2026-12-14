import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { addDays, format, parseISO } from "date-fns";
import { CorrectScheduleControl } from "../../src/components/plant-detail/CorrectScheduleControl";
import {
  careLogRepository,
  db,
  plantsRepository,
  type PlantRow,
} from "../../src/data/repositories";
import { todayISO } from "../../src/domain/schedule";
import type { EnrichmentDiagnosticEvent, EnrichmentDiagnostics } from "../../src/services/enrichment";

const today = todayISO();
const yesterday = format(addDays(parseISO(`${today}T12:00:00`), -1), "yyyy-MM-dd");
const tomorrow = format(addDays(parseISO(`${today}T12:00:00`), 1), "yyyy-MM-dd");

const plant: PlantRow = {
  id: "p1",
  speciesId: "monstera-deliciosa",
  displayName: "Big monstera",
  addedAt: "2026-11-01",
  activities: [
    {
      type: "watering",
      intervalDays: 7,
      lastCompletedAt: null,
      nextDueAt: yesterday, // overdue
    },
    {
      type: "fertilizing",
      intervalDays: 30,
      lastCompletedAt: null,
      nextDueAt: today, // due today
    },
    {
      type: "repotting",
      intervalDays: 540,
      lastCompletedAt: null,
      nextDueAt: tomorrow, // upcoming
    },
  ],
};

/* ------------------------------------------------------------------ */
/* 003 US3 (T032/T040) — manual addition of a missing activity          */
/* ------------------------------------------------------------------ */

const wateredPlant: PlantRow = {
  id: "manual-plant",
  speciesId: "monstera-deliciosa",
  displayName: "Big monstera",
  location: "living room",
  addedAt: "2026-11-01",
  activities: [
    { type: "watering", intervalDays: 7, lastCompletedAt: null, nextDueAt: "2026-12-20" },
  ],
};

function activityCollector(): EnrichmentDiagnostics & { events: EnrichmentDiagnosticEvent[] } {
  const events: EnrichmentDiagnosticEvent[] = [];
  const sink = ((event: EnrichmentDiagnosticEvent): void => {
    events.push(event);
  }) as EnrichmentDiagnostics & { events: EnrichmentDiagnosticEvent[] };
  sink.events = events;
  return sink;
}

describe("manual missing activity (003 T040, US3 / FR-017)", () => {
  beforeEach(async () => {
    // The file shares one fake-indexeddb instance across its describes.
    await db.plants.clear();
    await db.careLog.clear();
  });

  it("adds a missing fertilizing activity anchored at the current date", async () => {
    await plantsRepository.add(wateredPlant);
    await careLogRepository.add({
      id: "manual-log",
      plantId: "manual-plant",
      type: "watering",
      completedAt: "2026-12-10",
      note: "existing history",
    });
    const collector = activityCollector();
    render(<CorrectScheduleControl plant={wateredPlant} diagnostics={collector} />);
    const user = userEvent.setup();

    await user.selectOptions(screen.getByLabelText(/Add missing activity/i), "fertilizing");
    await user.type(screen.getByLabelText(/Interval for the new activity/i), "30");
    await user.click(screen.getByRole("button", { name: /Add activity/i }));

    const saved = await waitFor(async () => {
      const row = await plantsRepository.get("manual-plant");
      if (row === undefined || row.activities.length < 2) throw new Error("not saved yet");
      return row;
    });
    const fertilizing = saved.activities.find((a) => a.type === "fertilizing")!;
    expect(fertilizing.intervalDays).toBe(30);
    expect(fertilizing.lastCompletedAt).toBeNull();
    // Current-date anchor: next due = today + 30, never the addedAt anchor.
    expect(fertilizing.nextDueAt).toBe(
      format(addDays(parseISO(`${todayISO()}T12:00:00`), 30), "yyyy-MM-dd"),
    );
    // Every existing activity and all history entries are preserved.
    expect(saved.activities.find((a) => a.type === "watering")).toEqual(
      wateredPlant.activities[0],
    );
    expect((await careLogRepository.byPlant("manual-plant"))).toEqual([
      {
        id: "manual-log",
        plantId: "manual-plant",
        type: "watering",
        completedAt: "2026-12-10",
        note: "existing history",
      },
    ]);
    // One sanitized addActivity terminal event with safe species identity.
    expect(collector.events).toHaveLength(1);
    expect(collector.events[0]).toMatchObject({
      operation: "addActivity",
      outcome: "success",
      localSpeciesId: "monstera-deliciosa",
      nextAction: "none",
    });
    // The terminal event carries a FULL ISO datetime (contract, `at`).
    expect(collector.events[0]!.at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(JSON.stringify(collector.events)).not.toContain("Big monstera");
    expect(JSON.stringify(collector.events)).not.toContain("living room");
  });

  it("offers only the missing activity types so no duplicate can be added", () => {
    render(<CorrectScheduleControl plant={plant} />);
    const picker = screen.getByLabelText(/Add missing activity/i) as HTMLSelectElement;
    const values = Array.from(picker.options).map((option) => option.value);
    // watering is present; fertilizing/repotting exist in the fixture plant —
    // only humidity is missing, so exactly that one is offered.
    expect(values).toEqual(["", "humidity"]);
  });

  it("rejects an empty or invalid interval and changes nothing", async () => {
    await plantsRepository.add(wateredPlant);
    render(<CorrectScheduleControl plant={wateredPlant} diagnostics={activityCollector()} />);
    const user = userEvent.setup();
    await user.selectOptions(screen.getByLabelText(/Add missing activity/i), "fertilizing");
    expect(screen.getByRole("button", { name: /Add activity/i })).toBeDisabled();

    await user.type(screen.getByLabelText(/Interval for the new activity/i), "0");
    expect(screen.getByRole("button", { name: /Add activity/i })).toBeDisabled();
    expect(screen.queryByText(/interval must be a whole number of days/i)).toBeInTheDocument();

    // Nothing was written.
    expect((await plantsRepository.get("manual-plant"))!.activities).toHaveLength(1);
  });
});

describe("Correct schedule — advanced date corrections (007 UX-04)", () => {
  beforeEach(async () => {
    await db.plants.clear();
    await db.careLog.clear();
  });

  const correctedPlant: PlantRow = {
    id: "p-correct",
    speciesId: "monstera-deliciosa",
    displayName: "Fern Correct",
    addedAt: "2026-11-01",
    activities: [
      {
        type: "watering",
        intervalDays: 7,
        lastCompletedAt: "2026-12-08",
        nextDueAt: "2026-12-15",
      },
    ],
  };

  function renderControl(): void {
    render(<CorrectScheduleControl plant={correctedPlant} />);
  }

  it("no longer offers a duplicate interval editor — the routine editor lives on the card", () => {
    renderControl();
    expect(
      screen.getByRole("heading", { name: /Correct schedule/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Watering interval \(days\)/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apply" })).not.toBeInTheDocument();
  });

  it("exposes direct date corrections with a clear explanation", () => {
    renderControl();
    const last = screen.getByLabelText("Watering last completed date") as HTMLInputElement;
    expect(last).toHaveValue("2026-12-08");
    expect(
      screen.getByLabelText("Watering next due date"),
    ).toHaveValue("2026-12-15");
    // The section explains its own intent: literal dates, untouched history.
    expect(
      screen.getByText(/saved exactly as entered/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/History records are never changed here/i),
    ).toBeInTheDocument();
    // The routine editing path is named for the reader.
    expect(
      screen.getByText(/Edit on the plant card/i),
    ).toBeInTheDocument();
  });

  it("disables Apply with an explanation while nothing is changed", () => {
    renderControl();
    const apply = screen.getByRole("button", { name: "Apply Watering correction" });
    expect(apply).toBeDisabled();
    expect(
      screen.getByText(/already shows these dates/i),
    ).toBeInTheDocument();
  });

  it("applies a direct next-due override and changes nothing else", async () => {
    await plantsRepository.add(correctedPlant);
    renderControl();
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText("Watering next due date"));
    await user.type(screen.getByLabelText("Watering next due date"), "2027-01-05");
    await user.click(
      screen.getByRole("button", { name: "Apply Watering correction" }),
    );

    const saved = await waitFor(async () => {
      const row = await plantsRepository.get("p-correct");
      if (row === undefined || row.activities[0]!.nextDueAt !== "2027-01-05") {
        throw new Error("not saved yet");
      }
      return row;
    });
    expect(saved.activities[0]!.lastCompletedAt).toBe("2026-12-08");
    // An interval correction would re-anchor; an explicit next-due override
    // is exactly-as-typed (007 UX-04: the two intentions stay separate).
    expect(saved.activities[0]!.intervalDays).toBe(7);
    expect(await careLogRepository.byPlant("p-correct")).toHaveLength(0);
  });

  it("applies a last-completed correction as typed — dates are literal, not recomputed", async () => {
    await plantsRepository.add(correctedPlant);
    renderControl();
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText("Watering last completed date"));
    await user.type(screen.getByLabelText("Watering last completed date"), "2026-12-05");
    // The next due field is left as it shows; no hidden recompute happens.
    await user.click(
      screen.getByRole("button", { name: "Apply Watering correction" }),
    );

    const saved = await waitFor(async () => {
      const row = await plantsRepository.get("p-correct");
      if (row === undefined || row.activities[0]!.lastCompletedAt !== "2026-12-05") {
        throw new Error("not saved yet");
      }
      return row;
    });
    // nextDueAt keeps the shown value; the correction explains the rule
    // instead of surprising the user with derived dates.
    expect(saved.activities[0]!.nextDueAt).toBe("2026-12-15");
    expect((await careLogRepository.byPlant("p-correct"))).toHaveLength(0);
  });

  it("clears last completed when the field is left blank", async () => {
    await plantsRepository.add(correctedPlant);
    renderControl();
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText("Watering last completed date"));
    await user.click(
      screen.getByRole("button", { name: "Apply Watering correction" }),
    );
    const saved = await waitFor(async () => {
      const row = await plantsRepository.get("p-correct");
      if (row === undefined || row.activities[0]!.lastCompletedAt !== null) {
        throw new Error("not saved yet");
      }
      return row;
    });
    expect(saved.activities[0]!.nextDueAt).toBe("2026-12-15");
  });

  it("blocks impossible dates and explains the expected form", async () => {
    renderControl();
    const user = userEvent.setup();
    await user.clear(screen.getByLabelText("Watering last completed date"));
    await user.type(screen.getByLabelText("Watering last completed date"), "2026-02-30");
    expect(
      screen.getByRole("button", { name: "Apply Watering correction" }),
    ).toBeDisabled();
    expect(
      screen.getByText(/Enter real dates as YYYY-MM-DD/i),
    ).toBeInTheDocument();

    // A real calendar date re-enables the correction.
    await user.clear(screen.getByLabelText("Watering last completed date"));
    await user.type(screen.getByLabelText("Watering last completed date"), "2026-12-05");
    expect(
      screen.getByRole("button", { name: "Apply Watering correction" }),
    ).toBeEnabled();
  });

  it("reports a failed save without leaking the cause", async () => {
    await plantsRepository.add(correctedPlant);
    renderControl();
    const spy = vi
      .spyOn(plantsRepository, "update")
      .mockRejectedValueOnce(new Error("quota exceeded at /var/db"));
    try {
      const user = userEvent.setup();
      await user.clear(screen.getByLabelText("Watering last completed date"));
      await user.type(screen.getByLabelText("Watering last completed date"), "2026-12-05");
      await user.click(
        screen.getByRole("button", { name: "Apply Watering correction" }),
      );
      expect(
        await screen.findByText(/Could not save the correction/i),
      ).toBeInTheDocument();
      expect(screen.queryByText(/quota exceeded/)).not.toBeInTheDocument();
      expect(screen.queryByText(/\/var\/db/)).not.toBeInTheDocument();
      // The schedule is unchanged.
      expect(await plantsRepository.get("p-correct")).toEqual(correctedPlant);
    } finally {
      spy.mockRestore();
    }
  });
});
