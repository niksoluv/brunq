// T005: DesignProvider mounts once at the app root, themes children with the
// v1 palette, and follows prefers-color-scheme automatically (FR-003).
// Dark switching resolves in CSS (colorSchemeSelector "media"), so the
// observable JS contract is the system-preference signal (systemMode) plus
// the color-scheme variables available to components.
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { useColorScheme, useTheme } from "@mui/material/styles";
import { DesignProvider, designSchemes } from "../../src/design";

function Probe(): React.ReactElement {
  const theme = useTheme();
  const { systemMode } = useColorScheme();
  return (
    <span data-testid="probe">
      {theme.palette.primary.main}#{String(systemMode)}#
      {String(theme.vars?.["--brunq-soft-primary"])}
    </span>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DesignProvider (FR-003: automatic dark mode, no toggle)", () => {
  it("renders children with the light primary token and soft vars by default", () => {
    render(
      <DesignProvider>
        <Probe />
      </DesignProvider>,
    );
    expect(screen.getByTestId("probe").textContent).toContain("#2f6f3e#");
    expect(screen.getByTestId("probe").textContent).toContain("#e3efe2");
  });

  it("propagates the OS preference as dark when it reports dark", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-color-scheme: dark"),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        onchange: null,
        dispatchEvent: vi.fn(),
      })),
    );
    render(
      <DesignProvider>
        <Probe />
      </DesignProvider>,
    );
    expect(screen.getByTestId("probe").textContent).toMatch(/#dark#/);
  });

  it("defines both color schemes on the shared theme", () => {
    expect(designSchemes.light).toBeDefined();
    expect(designSchemes.dark).toBeDefined();
  });
});
