export type PayloadLanguage = "json" | "xml" | "text";

export type FormatResult = { ok: true; value: string } | { ok: false; error: string };

const CLOSER = { "{": "}", "[": "]" } as const;

/** Re-indents valid JSON text with two spaces, copying strings and numbers verbatim. */
function indent(text: string): string {
  const pad = (depth: number) => "\n".concat("  ".repeat(depth));
  let out = "";
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (c === '"') {
      let end = i + 1;
      while (text.charAt(end) !== '"') end += text.charAt(end) === "\\" ? 2 : 1;
      out += text.slice(i, end + 1);
      i = end;
    } else if (c === "{" || c === "[") {
      const next = text.slice(i + 1).search(/\S/);
      if (text[i + 1 + next] === CLOSER[c]) {
        out += c + CLOSER[c];
        i += next + 1;
      } else out += c + pad(++depth);
    } else if (c === "}" || c === "]") out += pad(--depth) + c;
    else if (c === ",") out += `,${pad(depth)}`;
    else if (c === ":") out += ": ";
    else if (!/\s/.test(c)) out += c;
  }
  return out;
}

/** Pretty-prints JSON with two spaces without touching its values; other languages come back unchanged. */
export function formatPayload(value: string, language: PayloadLanguage): FormatResult {
  if (language !== "json") return { ok: true, value };
  try {
    JSON.parse(value); // validation and the parser's message only; the output never goes through it
    return { ok: true, value: indent(value) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
