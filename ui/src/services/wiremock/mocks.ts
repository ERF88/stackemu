import { HttpResponse, http } from "msw";
import type { Mapping, MockSummary, RequestDetails, RequestSummary } from "./api";

const mocks: MockSummary[] = [
  {
    id: "orders-list",
    name: "List orders",
    method: "GET",
    url: "/orders",
    urlKind: "url",
    status: 200,
    fromFolder: true,
  },
  {
    id: "orders-create",
    method: "POST",
    url: "/orders",
    urlKind: "urlPath",
    status: 201,
    fromFolder: false,
  },
  {
    id: "health",
    name: "Health",
    method: "ANY",
    url: "/health.*",
    urlKind: "urlPattern",
    status: 204,
    fromFolder: false,
  },
];

/** A mapping as the API stores it, for any of the fixture mocks. */
const mapping = (id: string): Mapping => {
  const mock = mocks.find((m) => m.id === id) ?? (mocks[0] as MockSummary);
  return {
    id: mock.id,
    ...(mock.name ? { name: mock.name } : {}),
    request: { method: mock.method, [mock.urlKind]: mock.url },
    response: { status: mock.status, body: '{"ok":true}', headers: { "Content-Type": "application/json" } },
    ...(mock.fromFolder ? { metadata: { stackemu: { source: "mappings/orders.json" } } } : {}),
  };
};

const requests: RequestSummary[] = [
  {
    id: "req-matched",
    loggedAt: "2026-12-16T10:00:00Z",
    method: "GET",
    url: "/orders?page=1",
    status: 200,
    matched: true,
    mockId: "orders-list",
  },
  {
    id: "req-unmatched",
    loggedAt: "2026-12-16T10:00:05Z",
    method: "POST",
    url: "/payments",
    status: 404,
    matched: false,
  },
  {
    id: "req-binary",
    loggedAt: "2026-12-16T10:00:09Z",
    method: "PUT",
    url: "/upload",
    status: 404,
    matched: false,
  },
];

/** A journal request as the API describes it; the binary one carries a PNG signature as base64. */
const requestDetails = (id: string): RequestDetails => {
  const summary = requests.find((r) => r.id === id) ?? (requests[0] as RequestSummary);
  return {
    summary,
    requestHeaders: [
      { name: "Host", value: "localhost:8089" },
      { name: "Content-Type", value: id === "req-binary" ? "image/png" : "application/json" },
    ],
    requestBody:
      id === "req-binary"
        ? { text: "iVBORw0KGgoAAAANSUhEUg==", base64: true }
        : { text: '{"amount":10}', base64: false },
    responseHeaders: [{ name: "Content-Type", value: "application/json" }],
    responseBody: summary.matched ? { text: '{"ok":true}', base64: false } : undefined,
  };
};

export const wiremockFixtures = { mocks, requests, mapping, requestDetails };

const base = "/api/v1/services/wiremock";

/** The WireMock API as the tests see it; the journal stream sends the fixture requests once and stays open. */
export const wiremockHandlers = [
  http.get(`${base}/mocks`, () => HttpResponse.json(mocks)),
  http.post(`${base}/mocks`, async ({ request }) =>
    HttpResponse.json({ id: "created", ...((await request.json()) as Mapping) }, { status: 201 }),
  ),
  http.get(`${base}/mocks/export`, () => HttpResponse.json({ mappings: mocks.map((m) => mapping(m.id)) })),
  http.get(`${base}/mocks/:id`, ({ params }) => HttpResponse.json(mapping(String(params.id)))),
  http.put(`${base}/mocks/:id`, async ({ request, params }) =>
    HttpResponse.json({ ...((await request.json()) as Mapping), id: String(params.id) }),
  ),
  http.delete(`${base}/mocks/:id`, () => new HttpResponse(null, { status: 204 })),
  http.get(
    `${base}/requests/stream`,
    () =>
      new HttpResponse(
        new ReadableStream({
          start(controller) {
            const event = `event: requests\ndata: ${JSON.stringify({ requests })}\n\n`;
            controller.enqueue(new TextEncoder().encode(event));
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      ),
  ),
  http.get(`${base}/requests/:id`, ({ params }) => HttpResponse.json(requestDetails(String(params.id)))),
  http.delete(`${base}/requests`, () => new HttpResponse(null, { status: 204 })),
];
