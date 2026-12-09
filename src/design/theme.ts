import { createTheme, type ThemeOptions } from "@mui/material/styles";

/**
 * Single source of visual values (spec 002 FR-002): v1 palette and
 * light/dark schemes carried over verbatim from `styles/tokens.css`
 * (mapping: specs/002-mui-atomic-ui/data-model.md §Theme model).
 * Component shape/spacing/typography follow the library standard
 * (clarification Q1, palette-level migration). tokens.css is retired
 * only after this mapping is verified (FR-006).
 *
 * Dark switching follows the system via the v9 default
 * `colorSchemeSelector: "media"` — CSS media queries, no manual toggle,
 * no wrong-colored flash, no init script (FR-003). Soft tone surfaces
 * (v1 `--c-*-soft`) are custom CSS vars `--brunq-soft-*` per scheme,
 * so components need no JS-side scheme knowledge.
 */

declare module "@mui/material/styles" {
  // Soft tone surfaces ride the per-scheme custom CSS-variable slot.
  interface ColorSystemOptions {
    vars?: Record<string, string>;
  }
  interface ThemeVars {
    "--brunq-soft-primary": string;
    "--brunq-soft-danger": string;
    "--brunq-soft-warn": string;
    "--brunq-soft-info": string;
  }
}

/** The concrete palette value shape the design layer guarantees. */
interface SchemePalette {
  primary: { main: string; dark: string };
  error: { main: string };
  warning: { main: string };
  info: { main: string };
  background: { default: string; paper: string };
  text: { primary: string; secondary: string };
  divider: string;
}

interface SchemeDefinition {
  palette: SchemePalette;
  vars: Record<string, string>;
}

// No annotation: exact literal types flow into designSchemes' guarantee.
const palettes = {
  light: {
    primary: { main: "#2f6f3e", dark: "#24572f" },
    error: { main: "#a33a2a" },
    warning: { main: "#8a6d1f" },
    info: { main: "#31597a" },
    background: { default: "#f6f8f4", paper: "#ffffff" },
    text: { primary: "#22331f", secondary: "#5d6b55" },
    divider: "#dfe7d8",
  },
  dark: {
    primary: { main: "#6fbf7d", dark: "#8fd49c" },
    error: { main: "#e28d7d" },
    warning: { main: "#d9bd6c" },
    info: { main: "#7ba7cc" },
    background: { default: "#17211a", paper: "#1f2b23" },
    text: { primary: "#e8efe6", secondary: "#9fb09a" },
    divider: "#37503c",
  },
};

const softVars = {
  light: {
    "--brunq-soft-primary": "#e3efe2",
    "--brunq-soft-danger": "#f6e3df",
    "--brunq-soft-warn": "#f4ecd6",
    "--brunq-soft-info": "#e2ecf5",
  },
  dark: {
    "--brunq-soft-primary": "#254030",
    "--brunq-soft-danger": "#472420",
    "--brunq-soft-warn": "#3d3320",
    "--brunq-soft-info": "#22323f",
  },
};

export const designSchemes: {
  light: SchemeDefinition;
  dark: SchemeDefinition;
} = {
  light: { palette: palettes.light, vars: softVars.light },
  dark: { palette: palettes.dark, vars: softVars.dark },
};

export const designTheme = createTheme({
  cssVariables: true,
  shape: { borderRadius: 10 },
  colorSchemes: designSchemes,
} as ThemeOptions);
