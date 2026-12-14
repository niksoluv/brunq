import IconButton from "@mui/material/IconButton";
import type { ActivityType } from "../../domain/types";
import { ActivityIcon } from "./ActivityIcon";

/**
 * Circular one-tap completion action (004 contracts/design-layer.md §2).
 * Presentational only: the caller supplies the complete accessible name and
 * owns the completion wiring/error state; busy is communicated by the
 * disabled state (no spinner inside the button).
 */
export function ActivityAction(props: {
  /** Selects the glyph and the `data-activity` rail hook. */
  type: ActivityType;
  /** Complete accessible name, e.g. "Complete Watering for Orchid". */
  label: string;
  onClick: () => void;
  disabled?: boolean;
  /** Per-action in-flight marker → aria-disabled via `disabled` + test hook. */
  busy?: boolean;
}): React.ReactElement {
  return (
    <IconButton
      aria-label={props.label}
      // 007 UX-03: the icon is unlabeled visually — the native tooltip keeps
      // the consequence discoverable at a glance on hover-capable screens.
      title={props.label}
      onClick={props.onClick}
      disabled={props.disabled === true || props.busy === true}
      data-activity={props.type}
      data-busy={props.busy === true ? "true" : undefined}
      sx={{ border: "1px solid", borderColor: "divider", borderRadius: "50%" }}
    >
      <ActivityIcon type={props.type} />
    </IconButton>
  );
}
