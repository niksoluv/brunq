// T009-RED: TextField atom behavior (FR-009).
import React from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TextField } from "../../src/design";

describe("TextField atom", () => {
  it("binds its label for accessible lookup", () => {
    render(
      <TextField
        label="Name"
        value=""
        onChange={() => undefined}
        placeholder="Optional — e.g. Kitchen pothos"
      />,
    );
    expect(screen.getByLabelText("Name")).toHaveAttribute(
      "placeholder",
      "Optional — e.g. Kitchen pothos",
    );
  });

  it("is controlled through value + onChange", async () => {
    function Host(): React.ReactElement {
      const [value, setValue] = React.useState("");
      return (
        <TextField
          label="Name"
          value={value}
          onChange={setValue}
        />
      );
    }
    render(<Host />);
    await userEvent.setup().type(screen.getByLabelText("Name"), "abc");
    expect(screen.getByLabelText("Name")).toHaveValue("abc");
  });

  it("passes maxLength through (60-char caps, AddPlantForm parity)", () => {
    render(
      <TextField label="Name" value="" onChange={() => undefined} maxLength={60} />,
    );
    expect(screen.getByLabelText("Name")).toHaveAttribute("maxlength", "60");
  });

  it("supports numeric fields with bounds and an aria-label (US4 AdjustPlanControl)", () => {
    render(
      <TextField
        label="Days"
        value="7"
        onChange={() => undefined}
        type="number"
        min={1}
        max={365}
        inputAriaLabel="Watering interval (days)"
      />,
    );
    const input = screen.getByLabelText("Watering interval (days)");
    expect(input).toHaveAttribute("type", "number");
    expect(input).toHaveAttribute("min", "1");
    expect(input).toHaveAttribute("max", "365");
  });
});
