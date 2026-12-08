import { createRootRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { House } from "lucide-react";
import { useTranslation } from "react-i18next";
import { AppShell } from "@/components/shell/AppShell";
import { ServiceRail } from "@/components/shell/ServiceRail";

export const Route = createRootRoute({ component: Root });

function Root() {
  const { t } = useTranslation();
  const path = useRouterState({ select: (state) => state.location.pathname });
  // Service pages arrive with the first service modules (M1); until then the rail has the overview only.
  const items = [{ id: "overview", label: t("nav.overview"), href: "/", icon: House }];
  return (
    <AppShell rail={<ServiceRail items={items} current={path === "/" ? "overview" : path} />}>
      <Outlet />
    </AppShell>
  );
}
