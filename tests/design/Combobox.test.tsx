// T024: Combobox atom over the library combobox (Clarifications Q2, FR-009).
// Uncontrolled input; the screen (SpeciesSearch) owns repository filtering
// via onQueryChange. Keyboard operable (FR-012); portal rules (research §R7).
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Combobox } from "../../src/design";

const OPTIONS = [
  { id: "monstera-deliciosa", primary: "Swiss Cheese Vine", secondary: "Monstera deliciosa" },
  { id: "dracaena-trifasciata", primary: "Snake Plant", secondary: "Dracaena trifasciata" },
];

describe("Combobox atom (library-standard, clarification Q2)", () => {
  it("reports query changes and lists provided options (v1 option text)", async () => {
    const onQueryChange = vi.fn();
    render(
      <Combobox
        label="Search species"
        options={OPTIONS}
        onQueryChange={onQueryChange}
        onPick={() => undefined}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "st");
    expect(onQueryChange).toHaveBeenCalledWith("st");
    expect(
      screen.getByRole("option", { name: /Swiss Cheese Vine/ }),
    ).toBeInTheDocument();
    // v1 markup parity: "Common — Botanical" accessible name.
    expect(screen.getByRole("option", { name: /Snake Plant — Dracaena/ })).toBeInTheDocument();
  });

  it("supports keyboard selection of the highlighted match (FR-012)", async () => {
    const onPick = vi.fn();
    // The screen supplies repository-matched options only (v1 parity).
    render(
      <Combobox
        label="Search species"
        options={[OPTIONS[1]!]}
        onPick={onPick}
      />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "e");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Enter}");
    expect(onPick).toHaveBeenCalledWith(OPTIONS[1]);
    // Library-standard combobox semantics (clarification Q2): the picked
    // species stays displayed in the field. v1 cleared it as a side effect
    // of its custom listbox — deliberately not reproduced (US2 parity bar
    // covers result set + outcomes, which hold).
    expect(screen.getByLabelText("Search species")).toHaveValue(
      "Snake Plant — Dracaena trifasciata",
    );
  });

  it("Escape closes without picking — never implicit data change (FR-007)", async () => {
    const onPick = vi.fn();
    render(
      <Combobox label="Search species" options={OPTIONS} onPick={onPick} />,
    );
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Search species"), "st");
    await user.keyboard("{Escape}");
    expect(onPick).not.toHaveBeenCalled();
  });

  describe("origin/duplicate result metadata (003 T003/T005, FR-013/FR-014)", () => {
    /** Same display labels on purpose: identity must come from ids. */
    const MIXED_ORIGIN_OPTIONS = [
      {
        id: "bundled:violet-starbloom",
        primary: "Violet Starbloom",
        secondary: "Starbloom violacea",
        originLabel: "Bundled catalog",
      },
      {
        id: "perenual:101",
        primary: "Violet Starbloom",
        secondary: "Starbloom violacea",
        originLabel: "Perenual external species",
        duplicate: true,
      },
    ];

    it("renders origin labels accessibly per option", async () => {
      render(
        <Combobox
          label="Search species"
          options={MIXED_ORIGIN_OPTIONS}
          onPick={() => undefined}
        />,
      );
      await userEvent
        .setup()
        .type(screen.getByLabelText("Search species"), "violet");
      expect(
        screen.getByRole("option", { name: /Bundled catalog/ }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("option", { name: /Perenual external species/ }),
      ).toBeInTheDocument();
    });

    it("marks the likely duplicate option with visible text", async () => {
      render(
        <Combobox
          label="Search species"
          options={MIXED_ORIGIN_OPTIONS}
          onPick={() => undefined}
        />,
      );
      await userEvent
        .setup()
        .type(screen.getByLabelText("Search species"), "violet");
      expect(
        screen.getByRole("option", { name: /Likely duplicate/ }),
      ).toBeInTheDocument();
      expect(screen.getAllByRole("option").length).toBe(2);
    });

    it("keeps collision-free option identities when labels match", async () => {
      const onPick = vi.fn();
      render(
        <Combobox
          label="Search species"
          options={MIXED_ORIGIN_OPTIONS}
          onPick={onPick}
        />,
      );
      const user = userEvent.setup();
      await user.type(screen.getByLabelText("Search species"), "violet");
      // autoHighlight is on the first option: keyboard selection resolves by
      // id even though both options share a display label.
      await user.keyboard("{Enter}");
      expect(onPick).toHaveBeenCalledTimes(1);
      expect(onPick).toHaveBeenCalledWith(MIXED_ORIGIN_OPTIONS[0]);
    });

    it("keyboard-selects a metadata option and carries its identity (FR-013/FR-014)", async () => {
      const onPick = vi.fn();
      render(
        <Combobox
          label="Search species"
          options={MIXED_ORIGIN_OPTIONS}
          onPick={onPick}
        />,
      );
      const user = userEvent.setup();
      await user.type(screen.getByLabelText("Search species"), "violet");
      await user.keyboard("{ArrowDown}");
      await user.keyboard("{Enter}");
      expect(onPick).toHaveBeenCalledWith(MIXED_ORIGIN_OPTIONS[1]);
      expect(onPick.mock.calls[0]![0]).toMatchObject({
        id: "perenual:101",
        duplicate: true,
      });
    });
  });
});
