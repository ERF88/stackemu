import "../src/styles/app.css";
import type { Preview } from "@storybook/react-vite";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import i18n from "../src/i18n";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { THEME_KEY } from "../src/theme/theme";

const preview: Preview = {
  parameters: { a11y: { test: "error" }, layout: "fullscreen" },
  globalTypes: {
    theme: {
      description: "Theme",
      toolbar: { icon: "mirror", items: ["light", "dark"], dynamicTitle: true },
    },
    locale: {
      description: "Language",
      toolbar: { icon: "globe", items: ["en", "pt-BR"], dynamicTitle: true },
    },
  },
  initialGlobals: { theme: "light", locale: "en" },
  decorators: [
    (Story, { globals }) => {
      localStorage.setItem(THEME_KEY, globals.theme);
      void i18n.changeLanguage(globals.locale);
      const root = createRootRoute({
        component: () => (
          <ThemeProvider key={globals.theme}>
            <div className="min-h-dvh bg-background p-6 text-text">
              <Story />
            </div>
          </ThemeProvider>
        ),
      });
      return <RouterProvider router={createRouter({ routeTree: root, history: createMemoryHistory() })} />;
    },
  ],
};

export default preview;
