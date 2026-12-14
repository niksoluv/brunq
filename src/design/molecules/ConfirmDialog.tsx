import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import { Button } from "../atoms/Button";

/** ConfirmDialog molecule (v1 `ConfirmDialog.tsx`, FR-007): portal-rendered,
 * blocking until explicit confirm; backdrop/Esc = cancel (data unchanged).
 * `tone` colors the confirm action: "danger" (default) for destructive
 * dialogs, "primary" for reversible steps such as undo (007 UX-07). */
export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Confirm-button tone; undo-style dialogs pass "primary". */
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}): React.ReactElement {
  return (
    <Dialog
      open={props.open}
      onClose={props.onCancel}
      data-testid="confirm-dialog"
      aria-labelledby="confirm-dialog-title"
      keepMounted={false}
    >
      <DialogTitle id="confirm-dialog-title">{props.title}</DialogTitle>
      <DialogContent>
        <DialogContentText component="div">{props.message}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={props.onCancel}>
          {props.cancelLabel ?? "Cancel"}
        </Button>
        <Button
          variant={props.tone === "primary" ? "primary" : "danger"}
          onClick={props.onConfirm}
        >
          {props.confirmLabel ?? "Confirm"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
