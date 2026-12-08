import { HttpResponse, http } from "msw";
import type { PlatformView } from "@/api/types";

export const platformIs = (view: PlatformView) => http.get("/api/v1/platform", () => HttpResponse.json(view));

/** Accepts a reload and hands each request to `seen`, so a test can inspect it. */
export const reloadAccepts = (view: PlatformView, seen: (request: Request) => void = () => {}) =>
  http.post("/api/v1/platform/reload", ({ request }) => {
    seen(request);
    return HttpResponse.json(view, { status: 202 });
  });
