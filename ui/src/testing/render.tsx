import "@/i18n";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { ThemeProvider } from "@/theme/ThemeProvider";

/** Renders at `path` inside the providers every component may use: router, theme and translations. */
export function renderWithProviders(ui: ReactNode, path = "/") {
  const rootRoute = createRootRoute({ component: () => <ThemeProvider>{ui}</ThemeProvider> });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return render(<RouterProvider router={router} />);
}
