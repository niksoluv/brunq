// T003: theme reproduces every v1 design-token value (FR-002).
// Canonical mapping: specs/002-mui-atomic-ui/data-model.md §Theme model.
// Soft tones are per-scheme custom CSS vars (--brunq-soft-*), so dark
// switching stays pure CSS (FR-003, research §R6).
import { describe, expect, it } from "vitest";
import { designSchemes, designTheme } from "../../src/design";

const light = designSchemes.light;
const dark = designSchemes.dark;

describe("design theme (FR-002: v1 palette carried over verbatim)", () => {
  it("reproduces the light primary + soft tones", () => {
    expect(light.palette?.primary?.main).toBe("#2f6f3e");
    expect(light.palette?.primary?.dark).toBe("#24572f");
    expect(light.vars?.["--brunq-soft-primary"]).toBe("#e3efe2");
  });

  it("reproduces the dark primary", () => {
    expect(dark.palette?.primary?.main).toBe("#6fbf7d");
    expect(dark.palette?.primary?.dark).toBe("#8fd49c");
    expect(dark.vars?.["--brunq-soft-primary"]).toBe("#254030");
  });

  it("reproduces error/warning/info in both schemes", () => {
    expect(light.palette?.error?.main).toBe("#a33a2a");
    expect(light.palette?.warning?.main).toBe("#8a6d1f");
    expect(light.palette?.info?.main).toBe("#31597a");
    expect(light.vars?.["--brunq-soft-danger"]).toBe("#f6e3df");
    expect(light.vars?.["--brunq-soft-warn"]).toBe("#f4ecd6");
    expect(light.vars?.["--brunq-soft-info"]).toBe("#e2ecf5");
    expect(dark.palette?.error?.main).toBe("#e28d7d");
    expect(dark.palette?.warning?.main).toBe("#d9bd6c");
    expect(dark.palette?.info?.main).toBe("#7ba7cc");
    expect(dark.vars?.["--brunq-soft-danger"]).toBe("#472420");
    expect(dark.vars?.["--brunq-soft-warn"]).toBe("#3d3320");
    expect(dark.vars?.["--brunq-soft-info"]).toBe("#22323f");
  });

  it("reproduces backgrounds, text, and divider in both schemes", () => {
    expect(light.palette?.background?.default).toBe("#f6f8f4");
    expect(light.palette?.background?.paper).toBe("#ffffff");
    expect(light.palette?.text?.primary).toBe("#22331f");
    expect(light.palette?.text?.secondary).toBe("#5d6b55");
    expect(light.palette?.divider).toBe("#dfe7d8");
    expect(dark.palette?.background?.default).toBe("#17211a");
    expect(dark.palette?.background?.paper).toBe("#1f2b23");
    expect(dark.palette?.text?.primary).toBe("#e8efe6");
    expect(dark.palette?.text?.secondary).toBe("#9fb09a");
    expect(dark.palette?.divider).toBe("#37503c");
  });

  it("reproduces v1 radii and the v1 4px-based spacing scale (8px unit)", () => {
    expect(designTheme.shape.borderRadius).toBe(10);
    // Static spacing resolves the 8px unit; at runtime the vars theme
    // emits calc from the --mui-spacing variable. v1 scale 4/8/12/16/24/32
    // equals unit × 0.5/1/1.5/2/3/4.
    expect(designTheme.spacing(0.5)).toBe("calc(0.5 * 8px)");
    expect(designTheme.spacing(1)).toBe("calc(1 * 8px)");
    expect(designTheme.spacing(1.5)).toBe("calc(1.5 * 8px)");
    expect(designTheme.spacing(2)).toBe("calc(2 * 8px)");
    expect(designTheme.spacing(3)).toBe("calc(3 * 8px)");
    expect(designTheme.spacing(4)).toBe("calc(4 * 8px)");
  });

  it("keeps the library-standard Roboto typography (clarification Q1)", () => {
    expect(designTheme.typography.fontFamily).toContain("Roboto");
  });
});
