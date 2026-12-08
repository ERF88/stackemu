import "@testing-library/jest-dom/vitest";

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
