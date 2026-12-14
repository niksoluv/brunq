import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    // 007 stabilization: the default worker count (CPUs−1) oversaturates an
    // 8-core machine with jsdom+react+fake-indexeddb forks. Live-query chains
    // then stretch past test timeouts at random (observed: a resolved screen
    // render taking >8s under load). With 4 forks the suite is stable and
    // wall-clock comparable; individual tests keep their own generous waits.
    maxWorkers: 4,
  },
});
