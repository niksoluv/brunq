// T016-RED: DeviceNotice molecule (FR-009, principle V for storage failures).
import { afterEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { render } from "@testing-library/react";
import { DeviceNotice } from "../../src/design";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("DeviceNotice molecule", () => {
  it("shows the first-run warning and offers dismissal", async () => {
    render(<DeviceNotice />);
    expect(
      screen.getByText(/live only on this device/),
    ).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(
      window.localStorage.getItem("brunq.device-notice.v1"),
    ).toBe("dismissed");
  });

  it("stays hidden once dismissed (per-browser convenience flag)", () => {
    window.localStorage.setItem("brunq.device-notice.v1", "dismissed");
    render(<DeviceNotice />);
    expect(screen.queryByText(/live only on this device/)).not.toBeInTheDocument();
  });

  it("shows the warning when storage is unavailable (never silently hides)", () => {
    const spy = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("storage blocked");
      });
    render(<DeviceNotice />);
    expect(screen.getByText(/live only on this device/)).toBeInTheDocument();
    expect(spy).toHaveBeenCalled();
  });
});
