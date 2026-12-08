import { createRootRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/AppShell";
import { PlatformServiceRail } from "@/components/shell/ServiceRail";

export const Route = createRootRoute({ component: Root });

function Root() {
  const path = useRouterState({ select: (state) => state.location.pathname });
  return (
    <AppShell rail={<PlatformServiceRail path={path} />}>
      <Outlet />
    </AppShell>
  );
}
