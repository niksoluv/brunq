// T017-RED: Layout organism (FR-009 + ErrorBoundary semantics, analysis C1).
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Layout } from "../../src/design";

function Throwing(): null {
  throw new Error("boom-for-test");
}

afterEach(() => {
  vi.restoreAllMocks();
  window.location.hash = "";
});

describe("Layout organism", () => {
  it("renders the app title, four nav items, and children", () => {
    render(
      <Layout active="Today">
        <p>screen content</p>
      </Layout>,
    );
    expect(screen.getByRole("heading", { name: /brunq/i })).toBeInTheDocument();
    for (const label of ["Today", "Plants", "Add plant", "Settings"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByText("screen content")).toBeInTheDocument();
  });

  it("marks the active navigation item with aria-current=page", () => {
    render(
      <Layout active="Settings">
        <p>x</p>
      </Layout>,
    );
    expect(screen.getByRole("button", { name: "Settings" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("button", { name: "Today" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("navigates via the hash router when a nav item is clicked", async () => {
    window.location.hash = "";
    render(
      <Layout active="Add plant">
        <p>x</p>
      </Layout>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Add plant" }));
    expect(window.location.hash).toBe("#/add");
  });

  it("navigates to the plant list from the Plants nav item (bug report: Plants showed the overview)", async () => {
    window.location.hash = "";
    render(
      <Layout active="Plants">
        <p>x</p>
      </Layout>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Plants" }));
    expect(window.location.hash).toBe("#/plants");
  });

  it("renders failures instead of swallowing them (principle V)", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <Layout active="Today">
        <Throwing />
      </Layout>,
    );
    expect(
      screen.getByText(/Something went wrong while rendering\./),
    ).toBeInTheDocument();
    expect(screen.getByText("boom-for-test")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reload/i })).toBeInTheDocument();
    expect(errorSpy).toHaveBeenCalled();
  });
});
