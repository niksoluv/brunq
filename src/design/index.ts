/**
 * The design layer's single public surface (contract Rule 1,
 * specs/002-mui-atomic-ui/contracts/design-layer.md). Screens import
 * UI only from here; library packages stay inside src/design/**.
 */
export { designTheme, designSchemes } from "./theme";
export { DesignProvider } from "./ThemeProvider";
