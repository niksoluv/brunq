// 005 T004 — ExternalLink atom (contracts/plant-imagery-ui.md §2): a real,
// visible link that opens a new tab with safe `rel` behavior.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ExternalLink } from "../../src/design";

describe("ExternalLink atom", () => {
  it("renders a visible link to the destination", () => {
    render(
      <ExternalLink href="https://perenual.com/plant-species-database-search-finder/species/2963">
        View on Perenual
      </ExternalLink>,
    );
    const link = screen.getByRole("link", { name: "View on Perenual" });
    expect(link).toHaveAttribute(
      "href",
      "https://perenual.com/plant-species-database-search-finder/species/2963",
    );
    expect(link).toHaveTextContent("View on Perenual");
  });

  it("opens a new tab safely", () => {
    render(
      <ExternalLink href="https://licenses.invalid/by-sa/4.0">
        CC BY-SA 4.0
      </ExternalLink>,
    );
    const link = screen.getByRole("link", { name: "CC BY-SA 4.0" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link.dataset["external"]).toBe("true");
  });

  it("uses an explicit accessible name when supplied", () => {
    render(
      <ExternalLink
        href="https://perenual.com/plant-species-database-search-finder/species/2963"
        ariaLabel="View on Perenual (opens in a new tab)"
      >
        View on Perenual
      </ExternalLink>,
    );
    expect(
      screen.getByRole("link", {
        name: "View on Perenual (opens in a new tab)",
      }),
    ).toBeInTheDocument();
  });
});
