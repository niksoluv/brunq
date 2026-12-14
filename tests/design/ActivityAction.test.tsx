// 004 US2 atom tests (contracts/design-layer.md §1–§2): the decorative
// per-type glyph and the circular one-tap action button.
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ActivityAction, ActivityIcon } from "../../src/design";

const TYPES = ["watering", "fertilizing", "repotting", "humidity"] as const;

describe("ActivityIcon (004, contracts/design-layer.md §1)", () => {
  it.each(TYPES)("renders a decorative %s glyph with the stable hook", (type) => {
    const { container } = render(<ActivityIcon type={type} />);
    const svg = container.querySelector(`svg[data-activity="${type}"]`);
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("draws a distinct glyph per activity type", () => {
    const markups = TYPES.map((type) => {
      const { container, unmount } = render(<ActivityIcon type={type} />);
      const markup = container.querySelector("svg")!.innerHTML;
      unmount();
      return markup;
    });
    expect(new Set(markups).size).toBe(TYPES.length);
  });
});

describe("ActivityAction (004, contracts/design-layer.md §2)", () => {
  const label = "Complete Watering for Orchid";

  it("is a circular icon button with the caller's accessible name verbatim", () => {
    render(<ActivityAction type="watering" label={label} onClick={() => {}} />);
    const button = screen.getByRole("button", { name: label });
    expect(button).toHaveClass("MuiIconButton-root");
    expect(button).toHaveAttribute("data-activity", "watering");
    expect(button.querySelector('svg[data-activity="watering"]')).not.toBeNull();
  });

  it("honors the disabled prop", () => {
    const onClick = vi.fn();
    render(
      <ActivityAction type="watering" label={label} onClick={onClick} disabled />,
    );
    const button = screen.getByRole("button", { name: label });
    expect(button).toBeDisabled();
  });

  it("renders the busy state as data-busy and disabled, without a spinner", () => {
    const onClick = vi.fn();
    render(<ActivityAction type="fertilizing" label={label} onClick={onClick} busy />);
    const button = screen.getByRole("button", { name: label });
    expect(button).toHaveAttribute("data-busy", "true");
    expect(button).toBeDisabled();
    // Busy is communicated by the disabled state, not a visible spinner.
    expect(button.querySelector(".MuiCircularProgress-root")).toBeNull();
  });

  it("carries a native tooltip so the icon is not unlabeled on compact screens (007 UX-03)", () => {
    render(<ActivityAction type="repotting" label={label} onClick={() => {}} />);
    const button = screen.getByRole("button", { name: label });
    expect(button).toHaveAttribute("title", label);
  });
});
