import type { Mapping, RequestDetails } from "../api";

export type { Mapping };
export type UrlKind = "url" | "urlPath" | "urlPattern" | "urlPathPattern";
export type MockForm = {
  name: string;
  method: string;
  urlKind: UrlKind;
  url: string;
  status: number;
  headers: { name: string; value: string }[];
  body: string;
};

export const URL_KINDS: UrlKind[] = ["url", "urlPath", "urlPattern", "urlPathPattern"];
export const METHODS = ["ANY", "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

const TOP_LEVEL = ["id", "uuid", "name", "request", "response", "persistent", "metadata"];
const RESPONSE_SHOWN = ["status", "headers", "body", "jsonBody"];

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

/** What the form shows of a mapping, and the JSON paths of everything else, which stays untouched. */
export function toForm(m: Mapping): { form: MockForm; hidden: string[] } {
  const request = record(m.request);
  const response = record(m.response);
  const urlKind = URL_KINDS.find((kind) => request[kind] !== undefined) ?? "urlPath";
  const headers = Object.entries(record(response.headers));

  const hidden = [
    ...Object.keys(m).filter((key) => !TOP_LEVEL.includes(key)),
    ...Object.keys(request)
      .filter((key) => key !== "method" && !URL_KINDS.includes(key as UrlKind))
      .map((key) => `request.${key}`),
    ...Object.keys(response)
      .filter((key) => !RESPONSE_SHOWN.includes(key))
      .map((key) => `response.${key}`),
    ...headers.filter(([, value]) => typeof value !== "string").map(([name]) => `response.headers.${name}`),
  ];

  const body =
    response.jsonBody !== undefined
      ? JSON.stringify(response.jsonBody, null, 2)
      : typeof response.body === "string"
        ? response.body
        : "";
  return {
    form: {
      name: typeof m.name === "string" ? m.name : "",
      method: typeof request.method === "string" ? request.method : "ANY",
      urlKind,
      url: typeof request[urlKind] === "string" ? (request[urlKind] as string) : "",
      status: typeof response.status === "number" ? response.status : 200,
      headers: headers
        .filter((entry): entry is [string, string] => typeof entry[1] === "string")
        .map(([name, value]) => ({ name, value })),
      body,
    },
    hidden,
  };
}

/** True when the response body comes from a file or base64, which the form cannot edit. */
export const bodyLocked = (m: Mapping) =>
  record(m.response).bodyFileName !== undefined || record(m.response).base64Body !== undefined;

const parseJson = (text: string): { value: unknown } | undefined => {
  try {
    return { value: JSON.parse(text) };
  } catch {
    return undefined;
  }
};

/** A copy of `m` where only what the form changed differs: a field left as `toForm` showed it is not written back. */
export function applyForm(m: Mapping, f: MockForm): Mapping {
  const result = structuredClone(m);
  const shown = toForm(m).form;
  const changed = <K extends keyof MockForm>(...keys: K[]) =>
    keys.some((key) => JSON.stringify(f[key]) !== JSON.stringify(shown[key]));

  if (changed("name")) {
    if (f.name.trim() === "") delete result.name;
    else result.name = f.name;
  }

  if (changed("method", "urlKind", "url")) {
    const request = record(result.request);
    for (const kind of URL_KINDS.filter((kind) => kind !== f.urlKind)) delete request[kind];
    if (f.url === "") delete request[f.urlKind];
    else request[f.urlKind] = f.url;
    if (f.method === "ANY" && request.method === undefined) delete request.method;
    else request.method = f.method;
    result.request = request;
  }

  const response = record(result.response);
  if (changed("status")) response.status = f.status;
  if (changed("headers")) {
    const kept = Object.entries(record(response.headers)).filter(([, value]) => typeof value !== "string");
    const headers = Object.fromEntries([
      ...f.headers.filter((header) => header.name.trim() !== "").map((header) => [header.name, header.value]),
      ...kept,
    ]);
    if (Object.keys(headers).length === 0) delete response.headers;
    else response.headers = headers;
  }
  if (changed("body") && !bodyLocked(m)) {
    // assigning keeps a key where it was; only the key the body does not belong to goes away
    const parsed = f.body.trim() === "" ? undefined : parseJson(f.body);
    const [target, other] = parsed ? (["jsonBody", "body"] as const) : (["body", "jsonBody"] as const);
    delete response[other];
    if (f.body.trim() === "") delete response[target];
    else response[target] = parsed ? parsed.value : f.body;
  }
  if (result.response !== undefined || Object.keys(response).length > 0) result.response = response;
  return result;
}

/** A mock that answers 200 to exactly the request that went unmatched. */
export const fromRequest = (r: RequestDetails): Mapping => ({
  request: { method: r.summary.method, url: r.summary.url },
  response: { status: 200 },
});

export const blankMock = (): Mapping => ({
  request: { method: "GET", urlPath: "/" },
  response: { status: 200 },
});
