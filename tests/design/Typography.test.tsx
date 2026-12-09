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
