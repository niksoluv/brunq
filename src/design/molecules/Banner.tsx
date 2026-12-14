import MuiAlert from "@mui/material/Alert";

export type BannerKind = "error" | "warning" | "info" | "success";

/** Banner molecule (v1 `Banner.tsx`): `role="status"` semantics by default;
 * forms pass `role="alert"` for save errors (v1 parity, contract Rule 7).
 * Failures stay visible (FR-008). "success" confirms a completed work step
 * (007 UX-03). */
export function Banner(props: {
  kind: BannerKind;
  role?: "status" | "alert";
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <MuiAlert
      severity={props.kind}
      role={props.role ?? "status"}
      sx={{ mb: 1.5 }}
    >
      {props.children}
    </MuiAlert>
  );
}
