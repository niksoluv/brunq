// T011-RED: Typography atom variants (FR-009).
// Visual appearance per scheme is verified by the manual smoke (SC-007);
// here the contract is: each variant renders (stable testid hooks) with text.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Typography } from "../../src/design";

describe("Typography atom", () => {
  it.each([
    ["screenTitle", "My plants"],
    ["groupHeading", "OVERDUE"],
    ["cardTitle", "Kitchen pothos"],
    ["muted", "Never done yet"],
    ["attribution", "Source: plantknowledge.example (fetched 2026-12-01)"],
  ] as const)("renders the %s variant", (variant, text) => {
    render(<Typography variant={variant}>{text}</Typography>);
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByText(text).dataset["variant"]).toBe(variant);
  });
});

// 004 T002 (contracts/design-layer.md §3): the optional color role. The
// stable `data-color` hook lets the schedule card prove each date got its
// mapped role without depending on jsdom CSS resolution.
describe("Typography color role (004, contracts/design-layer.md §3)", () => {
  it.each(["primary", "warning", "info", "text-secondary"] as const)(
    "accepts the %s color role and renders the text",
    (role) => {
      render(<Typography color={role}>Colored text</Typography>);
      const element = screen.getByText("Colored text");
      expect(element).toBeInTheDocument();
      expect(element.dataset["color"]).toBe(role);
    },
  );

  it("keeps the absent-color rendering unchanged (no role attribute)", () => {
    render(<Typography>Plain text</Typography>);
    const element = screen.getByText("Plain text");
    expect(element.dataset["color"]).toBeUndefined();
    expect(element.dataset["variant"]).toBe("body");
  });

  it("keeps muted rendering unchanged when no role is passed", () => {
    render(<Typography variant="muted">Muted text</Typography>);
    const element = screen.getByText("Muted text");
    expect(element.dataset["variant"]).toBe("muted");
    expect(element.dataset["color"]).toBeUndefined();
  });
});
