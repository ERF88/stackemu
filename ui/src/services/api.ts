import i18n from "@/i18n";

/** Unwraps an openapi-fetch result: the data, or the problem+json body thrown as the error. */
export async function unwrap<T>(request: Promise<{ data?: T; error?: unknown }>): Promise<T> {
  const { data, error } = await request;
  if (error !== undefined) throw error;
  return data as T;
}

/**
 * The human-readable cause of a failed call: a phrase for the problem's kind in the chosen language, then its
 * `detail` (which the services write in English); an error of no known kind gives only its detail or message.
 */
export function toProblem(error: unknown): string {
  const kind = problemKind(error);
  const phrase = kind && i18n.exists(`problem.${kind}`) ? i18n.t(`problem.${kind}`) : undefined;
  return [phrase, detailOf(error, phrase === undefined)].filter(Boolean).join(" ");
}

function detailOf(error: unknown, fallback: boolean): string {
  if (typeof error === "object" && error !== null) {
    const { detail, message } = error as { detail?: unknown; message?: unknown };
    if (typeof detail === "string") return detail;
    if (typeof message === "string") return message;
    if (!fallback) return "";
  }
  return String(error);
}

/** The kind of a problem+json error (`conflict`, `not-found`, ...), if the error is one. */
export function problemKind(error: unknown): string | undefined {
  const { type } = (error ?? {}) as { type?: unknown };
  return typeof type === "string" ? type.replace("urn:stackemu:problem:", "") : undefined;
}

/** The platform answers 4xx for what trying again cannot fix (not ready, missing, invalid); anything else gets one more try. */
export const retry = (failureCount: number, error: unknown) => {
  const { status } = (error ?? {}) as { status?: unknown };
  return !(typeof status === "number" && status >= 400 && status < 500) && failureCount < 1;
};
