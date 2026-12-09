import MUICard from "@mui/material/Card";
import MUICardContent from "@mui/material/CardContent";
import { Button } from "../atoms/Button";
import { Typography } from "../atoms/Typography";

/** EmptyState molecule (v1 `EmptyState.tsx`): message + optional detail and
 * primary action. */
export function EmptyState(props: {
  message: string;
  detail?: string;
  action?: { label: string; onClick: () => void };
}): React.ReactElement {
  return (
    <MUICard sx={{ mb: 1.5 }}>
      <MUICardContent sx={{ display: "grid", gap: 1 }}>
        <Typography variant="cardTitle">{props.message}</Typography>
        {props.detail !== undefined ? (
          <Typography variant="muted">{props.detail}</Typography>
        ) : null}
        {props.action !== undefined ? (
          <>
            <Button variant="primary" onClick={props.action.onClick}>
              {props.action.label}
            </Button>
          </>
        ) : null}
      </MUICardContent>
    </MUICard>
  );
}
