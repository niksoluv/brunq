// T014-RED: EmptyState molecule (FR-009).
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EmptyState } from "../../src/design";

describe("EmptyState molecule", () => {
  it("renders message and optional detail without an action", () => {
    render(
      <EmptyState
        message="Nothing due right now."
        detail="Add a plant and the app will schedule its care."
      />,
    );
    expect(screen.getByText("Nothing due right now.")).toBeInTheDocument();
    expect(
      screen.getByText("Add a plant and the app will schedule its care."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders and fires its optional action", async () => {
    const onClick = vi.fn();
    render(
      <EmptyState
        message="No plants yet."
        action={{ label: "Add your first plant", onClick }}
      />,
    );
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Add your first plant" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
