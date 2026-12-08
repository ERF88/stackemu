import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

/** The page frame: a skip link, the rail on the left, and the page content. */
export function AppShell({ rail, children }: { rail: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-dvh bg-background text-text">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-accent-solid px-3 py-2 text-accent-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
      >
        {t("nav.skipToContent")}
      </a>
      {rail}
      <main id="content" tabIndex={-1} className="min-w-0 flex-1 overflow-y-auto outline-none">
        {children}
      </main>
    </div>
  );
}
