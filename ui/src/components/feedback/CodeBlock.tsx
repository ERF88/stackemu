import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCopy } from "@/lib/use-copy";

/** Code the reader is meant to copy, with a copy button and a live confirmation. */
export function CodeBlock({
  code,
  language,
  copyLabel,
}: {
  code: string;
  language: string;
  copyLabel: string;
}) {
  const { copy, message } = useCopy();
  return (
    <div className="relative rounded-md border border-border bg-surface-muted">
      <pre className="overflow-x-auto p-3 pr-12 font-mono text-xs" data-language={language}>
        <code>{code}</code>
      </pre>
      <Button
        variant="ghost"
        size="icon"
        aria-label={copyLabel}
        className="absolute top-1.5 right-1.5"
        onClick={() => copy(code)}
      >
        <Copy aria-hidden />
      </Button>
      <p role="status" aria-live="polite" className="sr-only">
        {message}
      </p>
    </div>
  );
}
