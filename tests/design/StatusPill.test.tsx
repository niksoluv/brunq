// T015-RED: StatusPill molecule (FR-009).
// C2 resolution (analysis finding): presentational — screens own the v1
// label text via `labels.ts`; the pill owns the tone per state.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusPill } from "../../src/design";

describe("StatusPill molecule", () => {
  it.each([
    ["overdue", "Overdue"],
    ["due_today", "Due today"],
    ["upcoming", "Upcoming"],
  ] as const)("renders the %s state with its v1 label", (state, label) => {
    render(<StatusPill state={state} label={label} />);
    const pill = screen.getByText(label);
    expect(pill).toBeInTheDocument();
    expect(pill.dataset["status"]).toBe(state);
  });
});
