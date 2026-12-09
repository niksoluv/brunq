// T008-RED: Button atom behavior (FR-009).
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "../../src/design";

describe("Button atom", () => {
  it("renders an accessible button that fires onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save plant</Button>);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Save plant" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("supports type=submit for forms (add-plant save)", () => {
    render(<Button type="submit">Save plant</Button>);
    expect(screen.getByRole("button")).toHaveAttribute("type", "submit");
  });

  it("defaults to type=button so forms do not submit implicitly", () => {
    render(<Button>Cancel</Button>);
    expect(screen.getByRole("button")).toHaveAttribute("type", "button");
  });

  it("exposes the danger and primary visual variants", () => {
    render(
      <>
        <Button variant="danger">Delete plant</Button>
        <Button variant="primary">Complete</Button>
      </>,
    );
    expect(
      screen.getByRole("button", { name: "Delete plant" }).dataset.variant,
    ).toBe("danger");
    expect(
      screen.getByRole("button", { name: "Complete" }).dataset.variant,
    ).toBe("primary");
  });

  it("keeps working with the keyboard (FR-012)", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Complete</Button>);
    const user = userEvent.setup();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("forwards aria-label for icon-free action naming", async () => {
    const onClick = vi.fn();
    render(
      <Button onClick={onClick} ariaLabel="Complete Watering for Pothos">
        Complete
      </Button>,
    );
    await userEvent.setup().click(
      screen.getByRole("button", { name: "Complete Watering for Pothos" }),
    );
    expect(onClick).toHaveBeenCalled();
  });
});
