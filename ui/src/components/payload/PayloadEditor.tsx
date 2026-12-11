import { json } from "@codemirror/lang-json";
import { xml } from "@codemirror/lang-xml";
import { EditorView } from "@codemirror/view";
import CodeMirror from "@uiw/react-codemirror";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatPayload, type PayloadLanguage } from "./payload-format";

const LANGUAGE = { json: [json()], xml: [xml()], text: [] };

// No syntax colors: the stock palette fails contrast in dark mode. Colors come from the design tokens so both themes follow the page.
const tokens = EditorView.theme({
  "&": { backgroundColor: "var(--surface)", color: "var(--text)", fontSize: "var(--text-xs)" },
  ".cm-content": { fontFamily: "var(--font-mono)", caretColor: "var(--text)" },
  ".cm-gutters": { backgroundColor: "var(--surface-muted)", color: "var(--text-muted)", border: "none" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--text)" },
  "&.cm-focused": { outline: "2px solid var(--accent)" },
});

/** An editable payload with a Format button and, for JSON, an inline validity message; `disabled` locks it. */
export function PayloadEditor({
  value,
  onChange,
  language,
  label,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  language: PayloadLanguage;
  label: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const result = formatPayload(value, language);
  return (
    <div className="flex flex-col gap-2">
      <div className={cn("overflow-hidden rounded-md border border-border", disabled && "opacity-60")}>
        <CodeMirror
          value={value}
          onChange={onChange}
          editable={!disabled}
          readOnly={disabled}
          theme="none"
          minHeight="8rem"
          maxHeight="24rem"
          basicSetup={{ foldGutter: false, highlightActiveLine: false, syntaxHighlighting: false }}
          extensions={[
            tokens,
            EditorView.contentAttributes.of({ "aria-label": label }),
            ...LANGUAGE[language],
          ]}
        />
      </div>
      <div className="flex items-center gap-3">
        {language === "json" && (
          <Button
            variant="outline"
            size="sm"
            disabled={disabled || !result.ok || result.value === value}
            onClick={() => result.ok && onChange(result.value)}
          >
            {t("payload.format")}
          </Button>
        )}
        {/* Always mounted, whatever the language, so screen readers announce each change of the message. */}
        <p role="status" className={result.ok ? "text-success text-xs" : "text-danger text-xs"}>
          {language !== "json" || value.trim() === "" ? "" : result.ok ? t("payload.valid") : result.error}
        </p>
      </div>
    </div>
  );
}
