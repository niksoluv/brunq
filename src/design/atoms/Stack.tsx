import Divider from "@mui/material/Divider";
import MuiStack from "@mui/material/Stack";

/** Stack atom — the flex layout primitive for the v1 row shapes
 * (.task-row, .row-actions, .history-item): direction/gap/wrap/justify,
 * with optional inter-item divider lines (theme divider color). */
export function Stack(props: {
  children: React.ReactNode;
  direction?: "row" | "column";
  /** Gap in spacing units (theme 8px unit), default 1. */
  gap?: number;
  wrap?: boolean;
  justify?: "flex-start" | "space-between";
  baseline?: boolean;
  divider?: boolean;
}): React.ReactElement {
  return (
    <MuiStack
      direction={props.direction ?? "row"}
      spacing={props.gap ?? 1}
      useFlexGap
      divider={
        props.divider === true ? (
          <Divider flexItem textAlign="left" />
        ) : undefined
      }
      sx={{
        justifyContent: props.justify,
        alignItems: props.baseline ? "baseline" : "center",
        flexWrap: props.wrap === true ? "wrap" : undefined,
      }}
    >
      {props.children}
    </MuiStack>
  );
}
