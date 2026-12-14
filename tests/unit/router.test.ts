import { describe, expect, it } from "vitest";
import { parseHash } from "../../src/router";

describe("parseHash security and compatibility", () => {
  it.each([
    ["#/plant/%"],
    ["#/plant/%ZZ"],
    ["#/plant/%E0%A4%A"],
  ])("falls back to overview for malformed encoding: %s", (hash) => {
    expect(parseHash(hash)).toEqual({ name: "overview" });
  });

  it("keeps decoding valid plant ids", () => {
    expect(parseHash("#/plant/green%20plant%2Fone")).toEqual({
      name: "plant",
      plantId: "green plant/one",
    });
  });

  it.each([
    ["", "overview"],
    ["#", "overview"],
    ["#/", "overview"],
    ["#/overview", "overview"],
    ["#/plants", "plants"],
    ["#/add", "add"],
    ["#/settings", "settings"],
    ["#/not-a-route", "overview"],
  ] as const)("maps %s to %s", (hash, name) => {
    expect(parseHash(hash)).toEqual({ name });
  });
});
