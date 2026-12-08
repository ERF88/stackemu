import { formatPayload, type PayloadLanguage } from "./payload-format";

/** A read-only payload; valid JSON is shown pretty-printed. */
export function PayloadViewer({ value, language = "text" }: { value: string; language?: PayloadLanguage }) {
  const shown = (() => {
    const result = formatPayload(value, language);
    return result.ok ? result.value : value;
  })();
  return (
    <pre
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region must be keyboard-focusable
      tabIndex={0}
      data-language={language}
      className="max-h-96 overflow-auto rounded-md border border-border bg-surface-muted p-3 font-mono text-xs"
    >
      <code>{shown}</code>
    </pre>
  );
}
