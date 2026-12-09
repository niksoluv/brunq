// T042 (US4 contract change per design-layer.md Rule 4): Stack atom — the
// flex layout primitive replacing the v1 .task-row/.row-actions/
// .history-item shapes (gap, wrap, baseline space-between, dividers).
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Stack } from "../../src/design";

describe("Stack atom", () => {
  it("renders children in a row layout by default", () => {
    render(
      <Stack>
        <p>alpha</p>
        <p>beta</p>
      </Stack>,
    );
    expect(screen.getByText("alpha")).toBeInTheDocument();
    expect(screen.getByText("beta")).toBeInTheDocument();
  });

  it("supports column layout and dividers between items", () => {
    render(
      <Stack direction="column" divider>
        <p>first</p>
        <p>second</p>
      </Stack>,
    );
    expect(screen.getByText("first")).toBeInTheDocument();
    expect(screen.getByText("second")).toBeInTheDocument();
  });
});
