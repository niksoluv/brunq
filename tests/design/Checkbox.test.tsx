// T010-RED: Checkbox atom behavior (FR-009).
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Checkbox } from "../../src/design";

describe("Checkbox atom", () => {
  it("binds a label and reports the next checked state", async () => {
    const onChange = vi.fn();
    render(
      <Checkbox id="reminders-toggle" label="Reminders" checked={false} onChange={onChange} />,
    );
    await userEvent.setup().click(screen.getByLabelText("Reminders"));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("can be disabled (in-flight permission request)", () => {
    const onChange = vi.fn();
    render(
      <Checkbox
        id="reminders-toggle"
        label="Reminders"
        checked
        disabled
        onChange={onChange}
      />,
    );
    // Native disabled semantics keep pointer/keyboard interactions inert.
    expect(screen.getByLabelText("Reminders")).toBeDisabled();
    expect(onChange).not.toHaveBeenCalled();
  });
});
