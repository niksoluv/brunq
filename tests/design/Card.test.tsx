// T041 (analysis C/E finding surfaced in US2): Card atom — replaces the v1
// `.card` block (border + radius + padding + soft shadow).
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Card } from "../../src/design";

describe("Card atom", () => {
  it("renders its content inside a card boundary", () => {
    render(
      <Card>
        <p>Card body</p>
      </Card>,
    );
    expect(screen.getByText("Card body")).toBeInTheDocument();
  });
});
