import CssBaseline from "@mui/material/CssBaseline";
import { ThemeProvider } from "@mui/material/styles";
import { designTheme } from "./theme";
import roboto400 from "@fontsource/roboto/files/roboto-latin-400-normal.woff2?url";
import roboto500 from "@fontsource/roboto/files/roboto-latin-500-normal.woff2?url";
import roboto700 from "@fontsource/roboto/files/roboto-latin-700-normal.woff2?url";

/**
 * Bundled library-standard typography (FR-004: zero CDNs), latin subset,
 * woff2 only (every supported browser) — research §R4, amended during US1:
 * the generic @fontsource CSS imports would pull every subset in both
 * woff2 and woff, blowing the FR-011 size ceiling.
 */
const fontCss = [400, 500, 700]
  .map((weight) => {
    const url = weight === 400 ? roboto400 : weight === 500 ? roboto500 : roboto700;
    return (
      `@font-face{font-family:Roboto;font-style:normal;` +
      `font-weight:${weight};font-display:swap;` +
      `src:url("${url}") format("woff2");` +
      `unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,` +
      `U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,` +
      `U+2212,U+2215,U+FEFF,U+FFFD;}`
    );
  })
  .join("");

const fontInjection = document.createElement("style");
fontInjection.dataset["id"] = "brunq-font-faces";
fontInjection.textContent = fontCss;
document.head.appendChild(fontInjection);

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
