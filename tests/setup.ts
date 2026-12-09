// Test bootstrap: in-browser IndexedDB for Dexie (jsdom has none) and
// vitest-aware jest-dom matchers. Cleanup between renders (no globals).
import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());
