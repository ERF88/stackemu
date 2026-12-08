import createClient from "openapi-fetch";
import type { paths } from "./schema";

/**
 * The StackEmu API, always on the console's own origin. fetch is looked up on each call, so
 * anything that wraps it later (tests, devtools) is honored.
 */
export const api = createClient<paths>({
  baseUrl: globalThis.location?.origin ?? "/",
  fetch: (request) => globalThis.fetch(request),
});
