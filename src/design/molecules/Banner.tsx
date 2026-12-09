import MuiAlert from "@mui/material/Alert";

export type BannerKind = "error" | "warning" | "info";

/** Banner molecule (v1 `Banner.tsx`): `role="status"` semantics preserved
 * exactly (contract Rule 7); failures stay visible (FR-008). */
export function Banner(props: {
  kind: BannerKind;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <MuiAlert severity={props.kind} role="status" sx={{ mb: 1.5 }}>
      {props.children}
    </MuiAlert>
  );
}
