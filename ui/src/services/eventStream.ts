import { toProblem } from "./api";

const PROBE_TIMEOUT_MS = 5000;

/** An event's JSON data, or undefined when it is not JSON. */
export function read<T>(event: Event): T | undefined {
  try {
    return JSON.parse((event as MessageEvent<string>).data);
  } catch {
    return undefined;
  }
}

/** Why the stream URL refused to open, from the problem it answers; undefined when it does not say in time. */
export async function refusal(url: string, signal: AbortSignal) {
  try {
    const response = await fetch(new URL(url, globalThis.location.href), {
      signal: AbortSignal.any([signal, AbortSignal.timeout(PROBE_TIMEOUT_MS)]),
    });
    if (response.ok) {
      await response.body?.cancel(); // it opens now: drop this second stream
      return undefined;
    }
    return toProblem(await response.json());
  } catch {
    return undefined;
  }
}
