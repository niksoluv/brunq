import MuiTypography from "@mui/material/Typography";

export type TypographyVariant =
  | "screenTitle"
  | "groupHeading"
  | "cardTitle"
  | "muted"
  | "attribution";

const COMPONENT: Record<
  TypographyVariant,
  "h2" | "h3" | "h4" | "p"
> = {
  screenTitle: "h2",
  groupHeading: "h3",
  cardTitle: "h4",
  muted: "p",
  attribution: "p",
};

/** Typography atom (v1 `.screen-title`, `.group-heading`,
 * `.plant-card-title`, `.muted`, `.attribution`). */
export function Typography(props: {
  variant: TypographyVariant;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <MuiTypography
      component={COMPONENT[props.variant]}
      color={props.variant === "muted" || props.variant === "attribution" ? "text.secondary" : undefined}
      variant={
        props.variant === "screenTitle"
          ? "h6"
          : props.variant === "groupHeading"
            ? "subtitle2"
            : props.variant === "cardTitle"
              ? "subtitle1"
              : props.variant === "attribution"
                ? "caption"
                : undefined
      }
      sx={
        props.variant === "groupHeading"
          ? { textTransform: "uppercase", letterSpacing: "0.05em" }
          : undefined
      }
      data-variant={props.variant}
    >
      {props.children}
    </MuiTypography>
  );
}
