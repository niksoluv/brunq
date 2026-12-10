// 005 T004 — PlantImage atom (contracts/plant-imagery-ui.md §1): a lazy,
// async-decoded, referrer-free image in a fixed-aspect slot that degrades to a
// labelled placeholder on a missing source or a load error.
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PlantImage } from "../../src/design";

describe("PlantImage atom", () => {
  it("renders the image with the caller's alt text", () => {
    const { container } = render(
      <PlantImage
        src="https://images.invalid/violet.jpg"
        alt="Big monstera"
        variant="hero"
      />,
    );
    const image = screen.getByRole("img", { name: "Big monstera" });
    expect(image).toHaveAttribute("src", "https://images.invalid/violet.jpg");
    expect(image).toHaveAttribute("alt", "Big monstera");
    expect(image.dataset["imageState"]).toBe("image");
    expect(container.querySelector('[data-image-state="image"]')).toBe(image);
  });

  it("loads lazily, decodes asynchronously, and sends no referrer", () => {
    render(
      <PlantImage
        src="https://images.invalid/violet.jpg"
        alt="Big monstera"
        variant="thumbnail"
      />,
    );
    const image = screen.getByRole("img", { name: "Big monstera" });
    expect(image).toHaveAttribute("loading", "lazy");
    expect(image).toHaveAttribute("decoding", "async");
    expect(image).toHaveAttribute("referrerpolicy", "no-referrer");
  });

  it("uses an image element for the thumbnail and hero variants", () => {
    const { container } = render(
      <>
        <PlantImage src="https://images.invalid/a.jpg" alt="A" variant="thumbnail" />
        <PlantImage src="https://images.invalid/b.jpg" alt="B" variant="hero" />
      </>,
    );
    expect(container.querySelectorAll("img")).toHaveLength(2);
    expect(container.querySelectorAll('[data-image-state="image"]')).toHaveLength(2);
  });

  it("renders the labelled placeholder without a source", () => {
    const { container } = render(
      <PlantImage alt="Big monstera" variant="hero" />,
    );
    const placeholder = screen.getByRole("img", {
      name: /Big monstera — no photo available/,
    });
    expect(placeholder.dataset["imageState"]).toBe("placeholder");
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("No photo")).toBeInTheDocument();
  });

  it("treats a null source as no image", () => {
    const { container } = render(
      <PlantImage src={null} alt="Big monstera" variant="thumbnail" />,
    );
    expect(container.querySelector("img")).toBeNull();
    expect(
      screen.getByRole("img", { name: /no photo available/ }).dataset["imageState"],
    ).toBe("placeholder");
  });

  it("swaps to the placeholder after a load error without a broken image", () => {
    const { container } = render(
      <PlantImage
        src="https://images.invalid/missing.jpg"
        alt="Big monstera"
        variant="hero"
      />,
    );
    fireEvent.error(screen.getByRole("img", { name: "Big monstera" }));

    expect(container.querySelector("img")).toBeNull();
    expect(
      screen.getByRole("img", { name: /Big monstera — no photo available/ })
        .dataset["imageState"],
    ).toBe("placeholder");
  });
});
