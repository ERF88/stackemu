export type PayloadLanguage = "json" | "xml" | "text";

export type FormatResult = { ok: true; value: string } | { ok: false; error: string };

/** Pretty-prints JSON with two spaces; other languages come back unchanged. */
export function formatPayload(value: string, language: PayloadLanguage): FormatResult {
  if (language !== "json") return { ok: true, value };
  try {
    return { ok: true, value: JSON.stringify(JSON.parse(value), null, 2) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
