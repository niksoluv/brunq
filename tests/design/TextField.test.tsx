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

  describe("password/credential masking (003 T003, FR-002)", () => {
    it("masks credential entry and blocks saved-credential autocomplete", () => {
      render(
        <TextField
          label="Perenual key"
          value=""
          onChange={() => undefined}
          type="password"
        />,
      );
      const input = screen.getByLabelText("Perenual key");
      expect(input).toHaveAttribute("type", "password");
      // The browser must not offer its saved credentials for this
      // app-local personal key (credential autocomplete semantics).
      expect(input).toHaveAttribute("autocomplete", "new-password");
    });

    it("never renders a typed credential as visible text (FR-003)", async () => {
      function Host(): React.ReactElement {
        const [value, setValue] = React.useState("");
        return (
          <TextField
            label="Perenual key"
            value={value}
            onChange={setValue}
            type="password"
          />
        );
      }
      render(<Host />);
      await userEvent
        .setup()
        .type(screen.getByLabelText("Perenual key"), "sentinel-typing-value");
      expect(screen.getByLabelText("Perenual key")).toHaveValue(
        "sentinel-typing-value",
      );
      // Masking is enforced beyond the visual type: the typed value appears
      // nowhere in rendered text content, only as the input's own value.
      expect(document.body.textContent).not.toContain("sentinel-typing-value");
    });

    it("keeps text/number fields free of password semantics", () => {
      render(<TextField label="Name" value="" onChange={() => undefined} />);
      const input = screen.getByLabelText("Name");
      expect(input).not.toHaveAttribute("type", "password");
      expect(input).not.toHaveAttribute("autocomplete", "new-password");
    });
  });
});
