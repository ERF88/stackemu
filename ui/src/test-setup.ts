import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { FakeEventSource } from "./test/event-source";
import { server } from "./test/server";

// jsdom has no matchMedia; the theme provider asks it for the system color scheme.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});
// jsdom does not scroll; the router restores scroll positions.
window.scrollTo = () => {};
Object.defineProperty(globalThis, "EventSource", { writable: true, value: FakeEventSource });

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  FakeEventSource.instances = [];
});
afterAll(() => server.close());
