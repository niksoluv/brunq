/**
 * The design layer's single public surface (contract Rule 1,
 * specs/002-mui-atomic-ui/contracts/design-layer.md). Screens import
 * UI only from here; library packages stay inside src/design/**.
 */
export { designTheme, designSchemes } from "./theme";
export { DesignProvider } from "./ThemeProvider";
export { Layout } from "./organisms/Layout";
export { ErrorBoundary } from "./organisms/ErrorBoundary";
export { Banner, type BannerKind } from "./molecules/Banner";
export { ConfirmDialog } from "./molecules/ConfirmDialog";
export { EmptyState } from "./molecules/EmptyState";
export { StatusPill, type DueState } from "./molecules/StatusPill";
export { DeviceNotice } from "./molecules/DeviceNotice";
export {
  Button,
  type ButtonProps,
} from "./atoms/Button";
export { TextField } from "./atoms/TextField";
export { Checkbox } from "./atoms/Checkbox";
export { Combobox, type ComboboxOption } from "./atoms/Combobox";
export { Card } from "./atoms/Card";
export { Stack } from "./atoms/Stack";
export {
  Typography,
  type TypographyVariant,
  type TypographyColor,
} from "./atoms/Typography";
export {
  ACTIVITY_DATE_COLOR,
  type ActivityDateColor,
} from "./activityColor";
export { ActivityIcon } from "./atoms/ActivityIcon";
export { ActivityAction } from "./atoms/ActivityAction";
export { PlantImage, type PlantImageProps } from "./atoms/PlantImage";
export { ExternalLink, type ExternalLinkProps } from "./atoms/ExternalLink";
export { NavLink, type NavLinkProps } from "./atoms/NavLink";
