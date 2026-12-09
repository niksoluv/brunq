// T013-RED: ConfirmDialog molecule (FR-007, portal rules research §R7).
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialog } from "../../src/design";

function Host(props: {
  onConfirm: () => void;
  onCancel: () => void;
  open?: boolean;
}): React.ReactElement {
  return (
    <ConfirmDialog
      open={props.open ?? true}
      title="Restore from backup?"
      message="This replaces your current plants and history."
      confirmLabel="Yes, restore"
      onConfirm={props.onConfirm}
      onCancel={props.onCancel}
    />
  );
}

describe("ConfirmDialog molecule (FR-007)", () => {
  it("renders nothing while closed", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<Host open={false} onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("shows a portal-rendered dialog with custom labels (research §R7)", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<Host onConfirm={onConfirm} onCancel={onCancel} />);
    // screen queries reach portal content via document.body.
    const dialog = screen.getByRole("dialog", { name: "Restore from backup?" });
    expect(dialog).toHaveTextContent(/replaces your current plants/);
    expect(screen.getByRole("button", { name: "Yes, restore" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("fires the explicit confirm action (blocking semantics)", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<Host onConfirm={onConfirm} onCancel={onCancel} />);
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Yes, restore" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("cancel leaves data untouched — never confirms implicitly", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<Host onConfirm={onConfirm} onCancel={onCancel} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
