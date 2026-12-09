import Chip from "@mui/material/Chip";

export type DueState = "overdue" | "due_today" | "upcoming";

const CSS_VAR: Record<DueState, string> = {
  overdue: "var(--brunq-soft-danger, #f6e3df)",
  due_today: "var(--brunq-soft-warn, #f4ecd6)",
  upcoming: "var(--brunq-soft-primary, #e3efe2)",
};

const COLOR: Record<DueState, "error" | "warning" | "primary"> = {
  overdue: "error",
  due_today: "warning",
  upcoming: "primary",
};

/** StatusPill molecule (v1 `.badge .badge-*` pills). Presentational per the
 * analysis C2 resolution: screens own the v1 label text (labels.ts), the pill
 * owns tone via per-scheme CSS vars. Tone per scheme verified in the smoke. */
export function StatusPill(props: {
  state: DueState;
  label: string;
}): React.ReactElement {
  return (
    <Chip
      color={COLOR[props.state]}
      sx={{
        backgroundColor: CSS_VAR[props.state],
        fontWeight: 600,
        borderRadius: 999,
        px: 1,
      }}
      label={<span data-status={props.state}>{props.label}</span>}
    />
  );
}
