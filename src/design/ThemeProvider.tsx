import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { designTheme } from "./theme";
import "@fontsource/roboto/300.css";
import "@fontsource/roboto/400.css";
import "@fontsource/roboto/500.css";
import "@fontsource/roboto/700.css";

/**
 * The app-root provider (contract Rule 5): mounted once in main.tsx.
 * Follows prefers-color-scheme automatically — no manual toggle (FR-003).
 */
export function DesignProvider(props: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <ThemeProvider theme={designTheme} defaultMode="system">
      <CssBaseline enableColorScheme />
      {props.children}
    </ThemeProvider>
  );
}
