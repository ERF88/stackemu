import { X } from "lucide-react";
import { type FormEvent, type ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { PayloadEditor } from "@/components/payload/PayloadEditor";
import { formatPayload } from "@/components/payload/payload-format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toProblem } from "../../api";
import {
  applyForm,
  bodyLocked,
  type Mapping,
  METHODS,
  type MockForm,
  toForm,
  URL_KINDS,
  type UrlKind,
} from "./mockForm";

type Tab = "form" | "json";
type Parsed = { mapping: Mapping } | { error: string };

const SELECT =
  "h-8 w-full min-w-0 rounded-md border border-border bg-surface px-2 text-sm disabled:opacity-50";

const validStatus = (status: number) => Number.isInteger(status) && status >= 100 && status <= 599;

/** Whether a header row repeats a name set above it; names ignore case, and WireMock keeps only one value per name. */
const repeatsAbove = (headers: MockForm["headers"], index: number) => {
  const name = headers[index]?.name.trim().toLowerCase();
  return !!name && headers.slice(0, index).some((header) => header.name.trim().toLowerCase() === name);
};

const validForm = (form: MockForm) =>
  validStatus(form.status) && form.headers.every((_, index) => !repeatsAbove(form.headers, index));

const parse = (text: string): Parsed => {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? { mapping: value as Mapping }
      : { error: "object" };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
};

function Field({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function FormFields({
  form,
  onChange,
  locked,
}: {
  form: MockForm;
  onChange: (form: MockForm) => void;
  locked: boolean;
}) {
  const { t } = useTranslation();
  const id = useId();
  const statusOk = validStatus(form.status);
  const methods = METHODS.includes(form.method) ? METHODS : [...METHODS, form.method];
  const setHeader = (index: number, part: Partial<MockForm["headers"][number]>) =>
    onChange({
      ...form,
      headers: form.headers.map((header, at) => (at === index ? { ...header, ...part } : header)),
    });

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Field label={t("wiremock.editor.name")} id={`${id}-name`}>
        <Input
          id={`${id}-name`}
          value={form.name}
          onChange={(event) => onChange({ ...form, name: event.target.value })}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-[8rem_12rem_1fr]">
        <Field label={t("wiremock.editor.method")} id={`${id}-method`}>
          <select
            id={`${id}-method`}
            className={SELECT}
            value={form.method}
            onChange={(event) => onChange({ ...form, method: event.target.value })}
          >
            {methods.map((method) => (
              <option key={method}>{method}</option>
            ))}
          </select>
        </Field>
        <Field label={t("wiremock.editor.urlKind")} id={`${id}-kind`}>
          <select
            id={`${id}-kind`}
            className={SELECT}
            value={form.urlKind}
            onChange={(event) => onChange({ ...form, urlKind: event.target.value as UrlKind })}
          >
            {URL_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`wiremock.editor.urlKinds.${kind}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("wiremock.editor.url")} id={`${id}-url`}>
          <Input
            id={`${id}-url`}
            className="font-mono"
            value={form.url}
            onChange={(event) => onChange({ ...form, url: event.target.value })}
          />
        </Field>
      </div>
      <Field label={t("wiremock.editor.status")} id={`${id}-status`}>
        <Input
          id={`${id}-status`}
          type="number"
          min={100}
          max={599}
          className="w-28"
          value={form.status}
          aria-invalid={!statusOk}
          aria-describedby={statusOk ? undefined : `${id}-status-hint`}
          onChange={(event) => onChange({ ...form, status: Number(event.target.value) })}
        />
        {!statusOk && (
          <p id={`${id}-status-hint`} className="text-danger text-sm">
            {t("wiremock.editor.invalidStatus")}
          </p>
        )}
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 font-medium text-sm">{t("wiremock.editor.headers")}</legend>
        {form.headers.map((header, index) => {
          const repeated = repeatsAbove(form.headers, index);
          return (
            // a header row has no id and rows only leave from the end of the list or by removal, so the position is its identity
            // biome-ignore lint/suspicious/noArrayIndexKey: rows carry no id
            <div key={index} className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Input
                  aria-label={t("wiremock.editor.headerName", { n: index + 1 })}
                  value={header.name}
                  aria-invalid={repeated}
                  aria-describedby={repeated ? `${id}-header-${index}` : undefined}
                  onChange={(event) => setHeader(index, { name: event.target.value })}
                />
                <Input
                  aria-label={t("wiremock.editor.headerValue", { n: index + 1 })}
                  value={header.value}
                  onChange={(event) => setHeader(index, { value: event.target.value })}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("wiremock.editor.removeHeader", { n: index + 1 })}
                  onClick={() => onChange({ ...form, headers: form.headers.filter((_, at) => at !== index) })}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
              {repeated && (
                <p id={`${id}-header-${index}`} className="text-danger text-sm">
                  {t("wiremock.editor.repeatedHeader")}
                </p>
              )}
            </div>
          );
        })}
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => onChange({ ...form, headers: [...form.headers, { name: "", value: "" }] })}
        >
          {t("wiremock.editor.addHeader")}
        </Button>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <PayloadEditor
          value={form.body}
          onChange={(body) => onChange({ ...form, body })}
          language={formatPayload(form.body, "json").ok ? "json" : "text"}
          label={t("wiremock.editor.body")}
          disabled={locked}
        />
        {locked && <p className="text-text-muted text-xs">{t("wiremock.editor.bodyLocked")}</p>}
      </div>
    </div>
  );
}

/** One mapping edited as a form or as its JSON; the form is a view that leaves everything it does not show alone. */
export function MockEditor({
  initial,
  onSave,
  saving,
  error,
  saveLabel,
  onEdit,
}: {
  initial: Mapping;
  onSave: (mapping: Mapping) => void;
  saving: boolean;
  error?: unknown;
  saveLabel?: string;
  /** Called on every change the user makes, so a "saved" notice can go away. */
  onEdit?: () => void;
}) {
  const { t } = useTranslation();
  const [base, setBase] = useState(initial);
  const [form, setForm] = useState(() => toForm(initial).form);
  const [tab, setTab] = useState<Tab>("form");
  const [text, setText] = useState("");
  const problemId = useId();

  const parsed = parse(text);
  const hidden = toForm(base).hidden;

  const changeTab = (next: string) => {
    if (next === "json") {
      // an invalid status never reaches the JSON: the mock keeps the one it had
      const current = applyForm(
        base,
        validStatus(form.status) ? form : { ...form, status: toForm(base).form.status },
      );
      setBase(current);
      setText(JSON.stringify(current, null, 2));
      setTab("json");
    } else if ("mapping" in parsed) {
      setBase(parsed.mapping);
      setForm(toForm(parsed.mapping).form);
      setTab("form");
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (tab === "form") onSave(applyForm(base, form));
    else if ("mapping" in parsed) onSave(parsed.mapping);
  };
  const problem = "error" in parsed && parsed.error;
  const valid = tab === "form" ? validForm(form) : !problem;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Tabs value={tab} onValueChange={changeTab}>
        <TabsList>
          <TabsTrigger value="form">{t("wiremock.editor.form")}</TabsTrigger>
          <TabsTrigger value="json">{t("wiremock.editor.json")}</TabsTrigger>
        </TabsList>
        <TabsContent value="form" className="flex flex-col gap-4">
          {hidden.length > 0 && (
            <p className="text-sm text-text-muted">
              {t("wiremock.editor.hidden", { paths: hidden.join(", ") })}
            </p>
          )}
          <FormFields
            form={form}
            onChange={(next) => {
              setForm(next);
              onEdit?.();
            }}
            locked={bodyLocked(base)}
          />
        </TabsContent>
        <TabsContent value="json" className="flex flex-col gap-2">
          <PayloadEditor
            value={text}
            onChange={(next) => {
              setText(next);
              onEdit?.();
            }}
            language="json"
            label={t("wiremock.editor.jsonLabel")}
          />
          {problem && (
            <p id={problemId} role="alert" className="text-danger text-sm">
              {t("wiremock.editor.invalidJson")}
            </p>
          )}
        </TabsContent>
      </Tabs>
      {error !== undefined && error !== null && (
        <p role="alert" className="text-danger text-sm">
          {toProblem(error)}
        </p>
      )}
      <Button
        type="submit"
        className="self-start"
        disabled={saving || !valid}
        aria-describedby={tab === "json" && problem ? problemId : undefined}
      >
        {saveLabel ?? t("wiremock.editor.save")}
      </Button>
    </form>
  );
}
