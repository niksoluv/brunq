// T012-RED: Banner molecule (FR-009, contract Rule 7 parity).
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Banner } from "../../src/design";

describe("Banner molecule", () => {
  it.each(["error", "warning", "info"] as const)(
    "renders %s children with v1 status semantics",
    (kind) => {
      render(<Banner kind={kind}>Backup downloaded — 2 plant(s).</Banner>);
      const banner = screen.getByText(/Backup downloaded/);
      expect(banner.closest('[role="status"]')).toBeInTheDocument();
    },
  );

  it("keeps the error text visible and specific (FR-008)", () => {
    render(
      <Banner kind="error">Backup not accepted: unsupported version 99.</Banner>,
    );
    expect(
      screen.getByText(/Backup not accepted: unsupported version 99\./),
    ).toBeInTheDocument();
  });
});
