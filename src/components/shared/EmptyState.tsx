import React from "react";

export function EmptyState(props: {
  message: string;
  detail?: string;
  action?: { label: string; onClick: () => void };
}): React.ReactElement {
  return (
    <div className="card empty-state">
      <p>{props.message}</p>
      {props.detail !== undefined ? (
        <p className="muted">{props.detail}</p>
      ) : null}
      {props.action !== undefined ? (
        <button
          type="button"
          className="btn btn-primary"
          onClick={props.action.onClick}
        >
          {props.action.label}
        </button>
      ) : null}
    </div>
  );
}
