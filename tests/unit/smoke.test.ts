import { describe, expect, it } from "vitest";

describe("test harness", () => {
  it("boots vitest with jsdom and fake-indexeddb", () => {
    expect(typeof window).toBe("object");
    expect(indexedDB).toBeDefined();
  });
});
