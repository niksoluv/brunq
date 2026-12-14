// 004 US1 tests (contracts/plant-detail-ui.md §2, data-model.md §Presentation
// mapping): the leading ScheduleCard's identity header and schedule rows.
// US2 appends the action-rail behaviour below the US1 describes.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { addDays, format, parseISO } from "date-fns";
import { ScheduleCard } from "../../src/components/plant-detail/ScheduleCard";
import {
  careLogRepository,
  completeCareActivity,
  db,
  plantsRepository,
  type PerenualImage,
  type PlantRow,
  type SpeciesRow,
} from "../../src/data/repositories";
import { todayISO } from "../../src/domain/schedule";
import { ACTIVITY_LABEL } from "../../src/components/shared/labels";
import { ACTIVITY_DATE_COLOR } from "../../src/design";
import { perenualSpeciesPageUrl } from "../../src/services/perenual-links";

const today = todayISO();
const yesterday = format(addDays(parseISO(`${today}T12:00:00`), -1), "yyyy-MM-dd");
const tomorrow = format(addDays(parseISO(`${today}T12:00:00`), 1), "yyyy-MM-dd");

const plant: PlantRow = {
  id: "p1",
  speciesId: "monstera-deliciosa",
  displayName: "Big monstera",
  location: "living room",
  addedAt: "2026-11-01",
  activities: [
    {
      type: "watering",
      intervalDays: 7,
      lastCompletedAt: "2026-11-20",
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

const species: SpeciesRow = {
  id: "monstera-deliciosa",
  commonName: "Monstera",
  botanicalName: "Monstera deliciosa",
  aliases: [],
  careBaseline: { wateringIntervalDays: 7 },
  sourceNote: "test",
};

beforeEach(async () => {
  await db.plants.clear();
  await db.careLog.clear();
});

describe("ScheduleCard identity header (US1: FR-001)", () => {
  it("shows the display name as heading with the botanical name as secondary text", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    expect(screen.getByText("Big monstera")).toBeInTheDocument();
    expect(screen.getByText("Monstera deliciosa")).toBeInTheDocument();
    expect(screen.getByText(/Location: living room/)).toBeInTheDocument();
  });

  it("omits the scientific line for an unknown species but keeps the generic note", () => {
    const unknown: PlantRow = { ...plant, speciesId: null };
    render(<ScheduleCard plant={unknown} species={undefined} />);
    expect(screen.getByText("Big monstera")).toBeInTheDocument();
    expect(screen.queryByText("Monstera deliciosa")).not.toBeInTheDocument();
    expect(screen.getByText(/Species unknown — generic plan/)).toBeInTheDocument();
  });

  it("labels a catalog-missing species as generic without inventing a scientific line", () => {
    const orphan: PlantRow = { ...plant, speciesId: "no-such-species" };
    render(<ScheduleCard plant={orphan} species={undefined} />);
    expect(screen.getByText(/Species unknown — generic plan/)).toBeInTheDocument();
    expect(screen.getByText(/missing from the catalog/)).toBeInTheDocument();
    expect(screen.queryByText("Monstera deliciosa")).not.toBeInTheDocument();
  });

  it("falls back to the unnamed-plant label when no name or species exists", () => {
    render(
      <ScheduleCard
        plant={{ ...plant, displayName: undefined, speciesId: null }}
        species={undefined}
      />,
    );
    expect(screen.getByText("Unnamed plant")).toBeInTheDocument();
  });
});

describe("ScheduleCard schedule rows (US1: FR-002..FR-004)", () => {
  it("renders one row per activity in array order with visible labels", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    const labels = screen
      .getAllByText(/^(Watering|Fertilizing|Repotting)$/)
      .map((element) => element.textContent);
    expect(labels).toEqual(["Watering", "Fertilizing", "Repotting"]);
    // Kept information from the read-only plan view (contract §2 row 3).
    expect(screen.getByText(/Every 7 days/)).toBeInTheDocument();
    expect(screen.getByText(/Every 30 days/)).toBeInTheDocument();
    expect(screen.getByText(/Every 540 days/)).toBeInTheDocument();
    expect(screen.getByText(/Last completed: 2026-11-20/)).toBeInTheDocument();
  });

  it("keeps the due-state pill as the non-color emphasis cue", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    expect(screen.getByText("Overdue").dataset["status"]).toBe("overdue");
    expect(screen.getByText("Due today").dataset["status"]).toBe("due_today");
    expect(screen.getByText("Upcoming").dataset["status"]).toBe("upcoming");
  });

  it("colors each next-due date by activity type with a stable hook", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    const expected: ReadonlyArray<readonly [string, keyof typeof ACTIVITY_DATE_COLOR]> = [
      [yesterday, "watering"],
      [today, "fertilizing"],
      [tomorrow, "repotting"],
    ];
    for (const [date, type] of expected) {
      const value = screen.getByText(date);
      expect(value.dataset["activity"]).toBe(type);
      expect(value.dataset["color"]).toBe(ACTIVITY_DATE_COLOR[type]);
    }
  });
});

describe("ScheduleCard action rail (US2: FR-005..FR-008)", () => {
  it("offers one accessible action per activity, ordered with the rows", () => {
    render(<ScheduleCard plant={plant} species={species} />);
    // Completion actions only; editable rows also expose an "Edit" control.
    const buttons = screen.getAllByRole("button", { name: /^Complete / });
    expect(buttons).toHaveLength(plant.activities.length);
    const labels = screen.getAllByText(/^(Watering|Fertilizing|Repotting)$/);
    plant.activities.forEach((activity, index) => {
      const button = buttons[index]!;
      expect(button).toHaveAccessibleName(
        `Complete ${ACTIVITY_LABEL[activity.type]} for Big monstera`,
      );
      // The row label precedes its action button in document order.
      expect(
        labels[index]!.compareDocumentPosition(button) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
  });

  it("completes one activity for today through the real repository", async () => {
    await plantsRepository.add(plant);
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Complete Watering for Big monstera" }),
    );

    const expectedNextDue = format(
      addDays(parseISO(`${today}T12:00:00`), 7),
      "yyyy-MM-dd",
    );
    await waitFor(async () => {
      const saved = await plantsRepository.get("p1");
      const watering = saved!.activities.find((a) => a.type === "watering")!;
      expect(watering.lastCompletedAt).toBe(today);
      expect(watering.nextDueAt).toBe(expectedNextDue);
    });

    const saved = (await plantsRepository.get("p1"))!;
    // Every other activity and all intervals are untouched.
    expect(saved.activities.find((a) => a.type === "fertilizing")).toEqual(
      plant.activities[1],
    );
    expect(saved.activities.find((a) => a.type === "repotting")).toEqual(
      plant.activities[2],
    );
    expect(
      saved.activities.find((a) => a.type === "watering")!.intervalDays,
    ).toBe(7);

    // One history row appended with today's completion.
    const history = await careLogRepository.byPlant("p1");
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      plantId: "p1",
      type: "watering",
      completedAt: today,
    });
  });

  it("disables only the tapped action while its completion is in flight", async () => {
    let resolveCompletion!: () => void;
    const pending = new Promise<void>((resolve) => {
      resolveCompletion = resolve;
    });
    const complete: typeof completeCareActivity = vi.fn(() => pending);
    render(<ScheduleCard plant={plant} species={species} complete={complete} />);
    const user = userEvent.setup();
    const buttons = screen.getAllByRole("button");

    await user.click(buttons[0]!);
    expect(buttons[0]).toBeDisabled();
    expect(buttons[0]).toHaveAttribute("data-busy", "true");
    expect(buttons[1]).toBeEnabled();
    expect(buttons[2]).toBeEnabled();

    // A second tap on the same action is a no-op while in flight (disabled).
    expect(complete).toHaveBeenCalledTimes(1);
    expect(buttons[0]).toBeDisabled();

    resolveCompletion();
    await waitFor(() => expect(buttons[0]).toBeEnabled());
    expect(buttons[0]).not.toHaveAttribute("data-busy");
  });

  it("shows a specific message, keeps the schedule, and allows retry on failure", async () => {
    const complete: typeof completeCareActivity = vi.fn(() =>
      Promise.reject(new Error("EACCES: /dev/secret path")),
    );
    render(<ScheduleCard plant={plant} species={species} complete={complete} />);
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Complete Watering for Big monstera" }),
    );

    expect(
      await screen.findByText(/Could not record the Watering completion/),
    ).toBeInTheDocument();
    // Raw failure text never reaches the page.
    expect(screen.queryByText(/EACCES/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\/dev\/secret/)).not.toBeInTheDocument();
    // Pre-tap schedule intact and the action is retryable.
    expect(screen.getByText(yesterday)).toBeInTheDocument();
    expect(screen.getByText(today)).toBeInTheDocument();
    expect(screen.getByText(tomorrow)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Complete Watering for Big monstera" }),
    ).toBeEnabled();
  });

  it("clears the failure message after a successful retry", async () => {
    let calls = 0;
    const complete: typeof completeCareActivity = async () => {
      calls += 1;
      if (calls === 1) throw new Error("transient write failure");
    };
    render(<ScheduleCard plant={plant} species={species} complete={complete} />);
    const user = userEvent.setup();
    const button = screen.getByRole("button", {
      name: "Complete Watering for Big monstera",
    });

    await user.click(button);
    expect(
      await screen.findByText(/Could not record the Watering completion/),
    ).toBeInTheDocument();

    await user.click(button);
    await waitFor(() =>
      expect(
        screen.queryByText(/Could not record the Watering completion/),
      ).not.toBeInTheDocument(),
    );
  });
});

/* ------------------------------------------------------------------ */
/* 005 US2 — hero image and provider/license credit                    */
/* ------------------------------------------------------------------ */

const heroImage: PerenualImage = {
  url: "https://images.invalid/big-monstera-hero.jpg",
  thumbnailUrl: "https://images.invalid/big-monstera-thumb.jpg",
  licenseName: "CC BY-SA 4.0",
  licenseUrl: "https://licenses.invalid/by-sa/4.0",
};

describe("ScheduleCard hero image and credit (005 US2)", () => {
  it("renders the hero image with the plant name as its accessible description", () => {
    render(
      <ScheduleCard plant={plant} species={species} image={heroImage} />,
    );
    const hero = screen.getByRole("img", { name: "Big monstera" });
    expect(hero).toHaveAttribute("src", heroImage.url);
    expect(hero.dataset["imageState"]).toBe("image");
    expect(hero).toHaveAttribute("loading", "lazy");
    expect(hero).toHaveAttribute("referrerpolicy", "no-referrer");
  });

  it("places the hero above the existing identity block", () => {
    render(
      <ScheduleCard plant={plant} species={species} image={heroImage} />,
    );
    const hero = screen.getByRole("img", { name: "Big monstera" });
    const title = screen.getByText("Big monstera");
    expect(
      hero.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("credits the provider and links the license when name and URL exist", () => {
    render(
      <ScheduleCard plant={plant} species={species} image={heroImage} />,
    );
    expect(screen.getByText(/Photo: Perenual/)).toBeInTheDocument();
    const license = screen.getByRole("link", {
      name: "CC BY-SA 4.0 (opens in a new tab)",
    });
    expect(license).toHaveTextContent("CC BY-SA 4.0");
    expect(license).toHaveAttribute("href", heroImage.licenseUrl);
    expect(license.dataset["licenseUrl"]).toBe(heroImage.licenseUrl);
    expect(license).toHaveAttribute("target", "_blank");
    expect(license).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("shows a name-only license as plain text without a link", () => {
    render(
      <ScheduleCard
        plant={plant}
        species={species}
        image={{
          url: heroImage.url,
          thumbnailUrl: heroImage.thumbnailUrl,
          licenseName: "CC BY-SA 4.0",
        }}
      />,
    );
    expect(screen.getByText(/Photo: Perenual/)).toBeInTheDocument();
    expect(screen.getByText(/CC BY-SA 4\.0/)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /CC BY-SA 4.0/ }),
    ).not.toBeInTheDocument();
    expect(document.querySelector("[data-license-url]")).toBeNull();
  });

  it("links a URL-only license with the visible fallback label", () => {
    render(
      <ScheduleCard
        plant={plant}
        species={species}
        image={{
          url: heroImage.url,
          thumbnailUrl: heroImage.thumbnailUrl,
          licenseUrl: "https://licenses.invalid/by-sa/4.0",
        }}
      />,
    );
    expect(screen.getByText(/Photo: Perenual/)).toBeInTheDocument();
    const license = screen.getByRole("link", {
      name: "License (opens in a new tab)",
    });
    expect(license).toHaveTextContent("License");
    expect(license).toHaveAttribute("href", "https://licenses.invalid/by-sa/4.0");
    expect(license.dataset["licenseUrl"]).toBe(
      "https://licenses.invalid/by-sa/4.0",
    );
  });

  it("credits the provider only when license metadata is absent", () => {
    render(
      <ScheduleCard
        plant={plant}
        species={species}
        image={{ url: heroImage.url, thumbnailUrl: heroImage.thumbnailUrl }}
      />,
    );
    expect(screen.getByText(/Photo: Perenual/)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /CC BY-SA 4.0/ }),
    ).not.toBeInTheDocument();
    expect(document.querySelector("[data-license-url]")).toBeNull();
  });

  it("shows the placeholder and no credit when no image is available", () => {
    const { container } = render(<ScheduleCard plant={plant} species={species} />);
    expect(
      screen.getByRole("img", { name: /Big monstera — no photo available/ }).dataset[
        "imageState"
      ],
    ).toBe("placeholder");
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByText(/Photo: Perenual/)).not.toBeInTheDocument();
  });

  it("swaps to the placeholder on a load error while the schedule stays intact", () => {
    const { container } = render(
      <ScheduleCard plant={plant} species={species} image={heroImage} />,
    );
    fireEvent.error(screen.getByRole("img", { name: "Big monstera" }));

    expect(container.querySelector("img")).toBeNull();
    expect(
      screen.getByRole("img", { name: /no photo available/ }).dataset["imageState"],
    ).toBe("placeholder");
    // The schedule rows and their actions are unaffected.
    expect(screen.getByText("Watering")).toBeInTheDocument();
    expect(screen.getByText(/Every 7 days/)).toBeInTheDocument();
    expect(screen.getByText(yesterday)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Complete Watering for Big monstera" }),
    ).toBeInTheDocument();
  });
});

/* ------------------------------------------------------------------ */
/* 005 US3 — public Perenual plant-page link                           */
/* ------------------------------------------------------------------ */

describe("ScheduleCard provider page link (005 US3)", () => {
  const providerPageUrl = perenualSpeciesPageUrl(2963)!;

  it("shows a visible View on Perenual link for a confirmed match", () => {
    render(
      <ScheduleCard
        plant={plant}
        species={species}
        image={heroImage}
        providerPageUrl={providerPageUrl}
      />,
    );
    const link = screen.getByRole("link", { name: /View on Perenual/ });
    expect(link).toBeVisible();
    expect(link).toHaveTextContent("View on Perenual");
    expect(link).toHaveAttribute("href", providerPageUrl);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.dataset["external"]).toBe("true");
  });

  it("names the new-tab behavior in the accessible name", () => {
    render(
      <ScheduleCard
        plant={plant}
        species={species}
        providerPageUrl={providerPageUrl}
      />,
    );
    expect(
      screen.getByRole("link", {
        name: "View on Perenual (opens in a new tab)",
      }),
    ).toBeInTheDocument();
  });

  it("never carries a credential, a query key, or an API path", () => {
    render(
      <ScheduleCard
        plant={plant}
        species={species}
        providerPageUrl={providerPageUrl}
      />,
    );
    const href = screen
      .getByRole("link", { name: /View on Perenual/ })
      .getAttribute("href")!;
    expect(href).toBe(
      "https://perenual.com/plant-species-database-search-finder/species/2963",
    );
    expect(href).not.toContain("key=");
    expect(href).not.toContain("/api/");
    expect(href).not.toContain("@");
  });

  it("shows no provider link without a confirmed match", () => {
    render(<ScheduleCard plant={plant} species={species} image={heroImage} />);
    expect(
      screen.queryByRole("link", { name: /View on Perenual/ }),
    ).not.toBeInTheDocument();
  });
});

// Follow-up (user request): correct a watering/fertilizing entry — interval,
// next-due date, and last-completed date — inline on the leading card.
describe("ScheduleCard inline interval editing (007 UX-04: the routine editor)", () => {
  const openWateringEditor = async (): Promise<void> => {
    const user = userEvent.setup();
    await user.click(
      screen.getByRole("button", { name: "Edit Watering for Big monstera" }),
    );
  };

  it("offers the routine interval editor on every activity row (007 UX-04)", () => {
    // A dedicated four-activity plant proves the editor is universal,
    // including types the pre-007 card left read-only.
    const fullPlant: PlantRow = {
      ...plant,
      activities: [
        ...plant.activities,
        { type: "humidity", intervalDays: 7, lastCompletedAt: null, nextDueAt: tomorrow },
      ],
    };
    render(<ScheduleCard plant={fullPlant} species={species} />);
    for (const label of ["Watering", "Fertilizing", "Repotting", "Humidity"]) {
      expect(
        screen.getByRole("button", {
          name: `Edit ${label} for Big monstera`,
        }),
      ).toBeInTheDocument();
    }
    // Date correction no longer lives on the card — Advanced correction
    // handles direct date entry.
    expect(
      screen.queryByLabelText("Watering entry next due date"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText("Watering entry last completed date"),
    ).not.toBeInTheDocument();
  });

  it("saves the interval and re-anchors next due from the anchor, keeping everything else", async () => {
    await plantsRepository.add(plant);
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await openWateringEditor();
    await user.clear(screen.getByLabelText("Watering entry interval (days)"));
    await user.type(screen.getByLabelText("Watering entry interval (days)"), "10");
    await user.click(screen.getByRole("button", { name: "Save Watering changes" }));

    await waitFor(async () => {
      const saved = await plantsRepository.get("p1");
      expect(
        saved!.activities.find((a) => a.type === "watering")!.intervalDays,
      ).toBe(10);
    });
    const saved = (await plantsRepository.get("p1"))!;
    const watering = saved.activities.find((a) => a.type === "watering")!;
    // Anchor rule (FR-011): the anchor stays 2026-11-20; only the future
    // moves — 2026-11-20 + 10 = 2026-11-30.
    expect(watering.lastCompletedAt).toBe("2026-11-20");
    expect(watering.nextDueAt).toBe("2026-11-30");
    expect(saved.activities.find((a) => a.type === "fertilizing")).toEqual(
      plant.activities[1],
    );
    expect(saved.activities.find((a) => a.type === "repotting")).toEqual(
      plant.activities[2],
    );
    // The inline form closes after a successful save.
    expect(
      screen.queryByRole("button", { name: "Save Watering changes" }),
    ).not.toBeInTheDocument();
  });

  it("shows the per-activity valid range inline and blocks out-of-range values", async () => {
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await openWateringEditor();
    const save = screen.getByRole("button", { name: "Save Watering changes" });
    const interval = screen.getByLabelText("Watering entry interval (days)");

    await user.clear(interval);
    await user.type(interval, "0");
    expect(save).toBeDisabled();
    await user.clear(interval);
    await user.type(interval, "366");
    expect(save).toBeDisabled();
    expect(
      screen.getByText(/Valid range: 1–365 days for watering/i),
    ).toBeInTheDocument();
    await user.clear(interval);
    await user.type(interval, "7");
    expect(save).toBeEnabled();
    // The editor explains what the save recomputes.
    expect(
      screen.getByText(/recomputes the next due date/i),
    ).toBeInTheDocument();
  });

  it("keeps generated repotting baselines valid up to the 730 bound (007 UX-05)", async () => {
    await plantsRepository.add(plant);
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", { name: "Edit Repotting for Big monstera" }),
    );
    const interval = screen.getByLabelText("Repotting entry interval (days)");
    await user.clear(interval);
    await user.type(interval, "540");
    expect(
      screen.getByRole("button", { name: "Save Repotting changes" }),
    ).toBeEnabled();

    await user.clear(interval);
    await user.type(interval, "730");
    expect(
      screen.getByRole("button", { name: "Save Repotting changes" }),
    ).toBeEnabled();

    await user.clear(interval);
    await user.type(interval, "731");
    expect(
      screen.getByRole("button", { name: "Save Repotting changes" }),
    ).toBeDisabled();
    expect(
      screen.getByText(/Valid range: 1–730 days for repotting/i),
    ).toBeInTheDocument();
  });

  it("cancel discards the drafts and writes nothing", async () => {
    await plantsRepository.add(plant);
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await openWateringEditor();
    await user.clear(screen.getByLabelText("Watering entry interval (days)"));
    await user.type(screen.getByLabelText("Watering entry interval (days)"), "99");
    await user.click(
      screen.getByRole("button", { name: "Cancel Watering edit" }),
    );

    expect(
      screen.queryByRole("button", { name: "Save Watering changes" }),
    ).not.toBeInTheDocument();
    expect(await plantsRepository.get("p1")).toEqual(plant);
  });

  it("shows a specific message and keeps the form open when saving fails", async () => {
    const save = vi.fn(() =>
      Promise.reject(new Error("quota exceeded at /var/db")),
    );
    render(<ScheduleCard plant={plant} species={species} save={save} />);
    const user = userEvent.setup();
    await openWateringEditor();
    await user.click(screen.getByRole("button", { name: "Save Watering changes" }));

    expect(
      await screen.findByText(/Could not save the Watering changes/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/quota exceeded/)).not.toBeInTheDocument();
    expect(screen.queryByText(/\/var\/db/)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save Watering changes" }),
    ).toBeEnabled();
  });
});

describe("ScheduleCard completion success and undo (007 UX-03)", () => {
  beforeEach(async () => {
    await db.plants.clear();
    await db.careLog.clear();
  });

  it("confirms the completion with a notice and restores the previous state on undo", async () => {
    await plantsRepository.add(plant);
    await careLogRepository.add({
      id: "wold",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-11-10",
    });
    await careLogRepository.add({
      id: "wnew",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-11-20",
    });
    render(<ScheduleCard plant={plant} species={species} />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: /Complete Watering for Big monstera/i,
      }),
    );
    const nextDue = format(
      addDays(parseISO(`${today}T12:00:00`), 7),
      "yyyy-MM-dd",
    );
    expect(
      await screen.findByText(`Watered Big monstera · next due ${nextDue}`),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Undo Watering for Big monstera" }),
    );

    // Only today's completion record is removed; the earlier records stay
    // (newest first, matching the history ordering).
    await waitFor(async () => {
      const entries = await careLogRepository.byPlant("p1");
      expect(entries.map((e) => e.id)).toEqual(["wnew", "wold"]);
    });
    const watering = (await plantsRepository.get("p1"))!.activities.find(
      (a) => a.type === "watering",
    )!;
    expect(watering.lastCompletedAt).toBe("2026-11-20");
    expect(watering.nextDueAt).toBe("2026-11-27"); // 2026-11-20 + 7
    expect(screen.queryByText(/Watered Big monstera/)).not.toBeInTheDocument();
  });

  it("reports a failed undo without leaking the cause", async () => {
    await plantsRepository.add(plant);
    await careLogRepository.add({
      id: "wnew",
      plantId: "p1",
      type: "watering",
      completedAt: "2026-11-20",
    });
    const undo = vi.fn(() => Promise.reject(new Error("disk failure")));
    render(<ScheduleCard plant={plant} species={species} undo={undo} />);
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole("button", {
        name: /Complete Watering for Big monstera/i,
      }),
    );
    await user.click(
      await screen.findByRole("button", {
        name: "Undo Watering for Big monstera",
      }),
    );

    expect(
      await screen.findByText(/Could not undo the Watering completion/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/disk failure/)).not.toBeInTheDocument();
    // Nothing moved: the schedule and the log keep the completion.
    const watering = (await plantsRepository.get("p1"))!.activities.find(
      (a) => a.type === "watering",
    )!;
    expect(watering.lastCompletedAt).toBe(today);
    expect((await careLogRepository.byPlant("p1")).length).toBe(2);
  });
});
