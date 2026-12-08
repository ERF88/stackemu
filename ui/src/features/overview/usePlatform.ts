import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { PlatformView } from "@/api/types";

export const PLATFORM_KEY = ["platform"] as const;

export function usePlatform() {
  return useQuery({
    queryKey: PLATFORM_KEY,
    queryFn: async (): Promise<PlatformView> => {
      const { data, error } = await api.GET("/api/v1/platform");
      if (error || !data) throw new Error("platform unavailable");
      return data;
    },
  });
}

/** Asks StackEmu to read stackemu.yaml again; services then change through the event stream. */
export function useReload() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await api.POST("/api/v1/platform/reload", { body: {} as never });
      if (error) throw new Error("reload failed");
    },
    onSuccess: () => client.invalidateQueries({ queryKey: PLATFORM_KEY }),
  });
}
