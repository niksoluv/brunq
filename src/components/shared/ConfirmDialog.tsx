import React from "react";

/** Modal explicit confirmation (FR-015; export-format import rules). */
export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}): React.ReactElement | null {
  if (!props.open) return null;
  return (
    <div className="dialog-scrim" data-testid="confirm-dialog">
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
      >
        <h2 className="plant-card-title">{props.title}</h2>
        <div>{props.message}</div>
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={props.onCancel}>
            {props.cancelLabel ?? "Cancel"}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={props.onConfirm}
          >
            {props.confirmLabel ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
