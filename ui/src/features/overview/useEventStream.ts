import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { Activity, PlatformView, ServiceView } from "@/api/types";
import { PLATFORM_KEY } from "./usePlatform";

const ACTIVITY_LIMIT = 50;

const update = (client: QueryClient, change: (view: PlatformView) => PlatformView) =>
  client.setQueryData<PlatformView>(PLATFORM_KEY, (view) => (view ? change(view) : view));

/** Keeps the cached platform current from the server's event stream while the page is open. */
export function useEventStream() {
  const client = useQueryClient();

  useEffect(() => {
    const source = new EventSource("/api/v1/events");
    const onState = (event: MessageEvent<string>) => {
      const service: ServiceView = JSON.parse(event.data);
      update(client, (view) => ({
        ...view,
        services: view.services.some((s) => s.id === service.id)
          ? view.services.map((s) => (s.id === service.id ? service : s))
          : [...view.services, service],
      }));
    };
    const onActivity = (event: MessageEvent<string>) => {
      const item: Activity = JSON.parse(event.data);
      update(client, (view) => ({ ...view, activity: [item, ...view.activity].slice(0, ACTIVITY_LIMIT) }));
    };
    // After a reconnect, events may have been missed: read the whole state again.
    source.onopen = () => void client.invalidateQueries({ queryKey: PLATFORM_KEY });
    source.addEventListener("service-state", onState);
    const onRemoved = (event: MessageEvent<string>) => {
      const { serviceId }: { serviceId: string } = JSON.parse(event.data);
      update(client, (view) => ({ ...view, services: view.services.filter((s) => s.id !== serviceId) }));
    };
    source.addEventListener("activity", onActivity);
    source.addEventListener("service-removed", onRemoved);
    return () => source.close();
  }, [client]);
}
