import MuiTypography from "@mui/material/Typography";

export type TypographyVariant =
  | "body"
  | "screenTitle"
  | "groupHeading"
  | "cardTitle"
  | "muted"
  | "attribution";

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
 * `component="label"` + `htmlFor` covers the v1 settings file-input label. */
export function Typography(props: {
  variant?: TypographyVariant;
  component?: "label";
  htmlFor?: string;
  children: React.ReactNode;
}): React.ReactElement {
  const variant = props.variant ?? "body";
  const isMuted = variant === "muted" || variant === "attribution";
  return (
    <MuiTypography
      component={props.component ?? COMPONENT[variant]}
      htmlFor={props.htmlFor}
      color={isMuted ? "text.secondary" : undefined}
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
    >
      {props.children}
    </MuiTypography>
  );
}
