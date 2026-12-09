import MuiButton from "@mui/material/Button";

export interface ButtonProps {
  children: React.ReactNode;
  /** primary = contained, danger = outlined red, default = outlined */
  variant?: "primary" | "danger";
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
  ariaLabel?: string;
}

/** Button atom over the library Button (contract Rule 3): the v1 palette,
 * nothing speculative. danger = outlined red (v1 `.btn-danger` semantics). */
export function Button(props: ButtonProps): React.ReactElement {
  return (
    <MuiButton
      variant={props.variant === "primary" ? "contained" : "outlined"}
      color={props.variant === "danger" ? "error" : "primary"}
      type={props.type ?? "button"}
      onClick={props.onClick}
      disabled={props.disabled}
      aria-label={props.ariaLabel}
      data-variant={props.variant}
    >
      {props.children}
    </MuiButton>
  );
}
