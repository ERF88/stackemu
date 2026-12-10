import "@/i18n";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { ThemeProvider } from "@/theme/ThemeProvider";

export const testQueryClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

/** Renders at `path` inside the providers every component may use: router, queries, theme and translations. */
export function renderWithProviders(ui: ReactNode, path = "/") {
  const queryClient = testQueryClient();
  const rootRoute = createRootRoute({
    component: () => (
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>{ui}</ThemeProvider>
      </QueryClientProvider>
    ),
  });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  return { ...render(<RouterProvider router={router} />), queryClient, router };
}
