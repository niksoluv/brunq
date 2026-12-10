// 004 T003 (contracts/design-layer.md §4, data-model.md §Presentation
// mapping): the activity-type → date color-role mapping is design-owned,
// exhaustive over the four current types, and uses only existing roles.
import { describe, expect, it } from "vitest";
import { ACTIVITY_DATE_COLOR } from "../../src/design";

const ROLES = ["primary", "warning", "info", "text-secondary"] as const;

describe("ACTIVITY_DATE_COLOR (004, contracts/design-layer.md §4)", () => {
  it("maps each activity type to its documented date color role", () => {
    expect(ACTIVITY_DATE_COLOR).toEqual({
      watering: "info",
      fertilizing: "warning",
      humidity: "primary",
      repotting: "text-secondary",
    });
  });

  it("covers exactly the four current ActivityType keys", () => {
    expect(Object.keys(ACTIVITY_DATE_COLOR).sort()).toEqual([
      "fertilizing",
      "humidity",
      "repotting",
      "watering",
    ]);
  });

  it("uses only existing design-layer color roles", () => {
    for (const role of Object.values(ACTIVITY_DATE_COLOR)) {
      expect(ROLES).toContain(role);
    }
  });
});
