import MuiTypography from "@mui/material/Typography";

export type TypographyVariant =
  | "body"
  | "screenTitle"
  | "groupHeading"
  | "cardTitle"
  | "muted"
  | "attribution";

/** Design-owned color roles usable on any typography element
 *  (004 contracts/design-layer.md §3). They resolve through the existing
 *  scheme tokens; no new palette value is introduced. */
export type TypographyColor = "primary" | "warning" | "info" | "text-secondary";

/** Role → MUI color resolution. `text-secondary` maps to MUI's
 *  `textSecondary`, which resolves `palette.text.secondary` in both schemes. */
const MUI_COLOR: Record<TypographyColor, "primary" | "warning" | "info" | "textSecondary"> = {
  primary: "primary",
  warning: "warning",
  info: "info",
  "text-secondary": "textSecondary",
};

const COMPONENT: Record<
  TypographyVariant,
  "h2" | "h3" | "h4" | "p"
> = {
  body: "p",
  screenTitle: "h2",
  groupHeading: "h3",
  cardTitle: "h4",
  muted: "p",
  attribution: "p",
};

/** Typography atom (v1 `.screen-title`, `.group-heading`,
 * `.plant-card-title`, `.muted`, `.attribution`, and plain paragraphs).
 * `component="label"` + `htmlFor` covers the v1 settings file-input label.
 * The optional `color` role (004) is backward compatible: when absent the
 * element renders exactly as before. `dataActivity` exposes the stable
 * `data-activity` hook the schedule card uses for its colored date values. */
export function Typography(props: {
  variant?: TypographyVariant;
  component?: "label";
  htmlFor?: string;
  color?: TypographyColor;
  dataActivity?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const variant = props.variant ?? "body";
  const isMuted = variant === "muted" || variant === "attribution";
  return (
    <MuiTypography
      component={props.component ?? COMPONENT[variant]}
      htmlFor={props.htmlFor}
      color={
        props.color !== undefined
          ? MUI_COLOR[props.color]
          : isMuted
            ? "text.secondary"
            : undefined
      }
      variant={
        variant === "screenTitle"
          ? "h6"
          : variant === "groupHeading"
            ? "subtitle2"
            : variant === "cardTitle"
              ? "subtitle1"
              : variant === "attribution"
                ? "caption"
                : undefined
      }
      sx={
        variant === "groupHeading"
          ? { textTransform: "uppercase", letterSpacing: "0.05em" }
          : undefined
      }
      data-variant={variant}
      data-color={props.color}
      data-activity={props.dataActivity}
    >
      {props.children}
    </MuiTypography>
  );
}
