import { expect, it } from "vitest";
import type { RequestDetails } from "../api";
import { applyForm, bodyLocked, fromRequest, type Mapping, toForm } from "./mockForm";

const rich = (): Mapping => ({
  id: "m1",
  uuid: "m1",
  name: "Rich",
  priority: 3,
  scenarioName: "checkout",
  requiredScenarioState: "Started",
  request: {
    method: "POST",
    urlPath: "/orders",
    queryParameters: { page: { equalTo: "1" } },
    headers: { Accept: { contains: "json" } },
    bodyPatterns: [{ matchesJsonPath: "$.id" }],
  },
  response: {
    status: 200,
    headers: { "Content-Type": "application/json", "Set-Cookie": ["a=1", "b=2"] },
    jsonBody: { ok: true },
    fixedDelayMilliseconds: 250,
    transformers: ["response-template"],
  },
  persistent: true,
  metadata: { stackemu: { source: "mappings/a.json" }, owner: "me" },
});

it("toFormReadsTheCommonFields", () => {
  for (const kind of ["url", "urlPath", "urlPattern", "urlPathPattern"] as const) {
    const { form, hidden } = toForm({ request: { method: "GET", [kind]: "/x" }, response: { status: 204 } });
    expect(form).toMatchObject({ method: "GET", urlKind: kind, url: "/x", status: 204, body: "", name: "" });
    expect(hidden).toEqual([]);
  }
  const { form } = toForm(rich());
  expect(form.name).toBe("Rich");
  expect(form.headers).toEqual([{ name: "Content-Type", value: "application/json" }]);
  expect(form.body).toBe('{\n  "ok": true\n}');
  expect(toForm({ request: {}, response: {} }).form).toMatchObject({ method: "ANY", status: 200, url: "" });
});

it("toFormListsWhatItDoesNotShow", () => {
  expect(toForm(rich()).hidden.sort()).toEqual(
    [
      "priority",
      "scenarioName",
      "requiredScenarioState",
      "request.queryParameters",
      "request.headers",
      "request.bodyPatterns",
      "response.fixedDelayMilliseconds",
      "response.transformers",
      "response.headers.Set-Cookie",
    ].sort(),
  );
});

it("applyKeepsWhatTheFormDoesNotShow", () => {
  const original = rich();
  const { form } = toForm(original);
  const saved = applyForm(original, { ...form, status: 201 });

  const response = saved.response as Record<string, unknown>;
  expect(response.status).toBe(201);
  const expected = rich();
  (expected.response as Record<string, unknown>).status = 201;
  for (const path of [
    ["priority"],
    ["scenarioName"],
    ["requiredScenarioState"],
    ["persistent"],
    ["metadata"],
    ["request", "queryParameters"],
    ["request", "headers"],
    ["request", "bodyPatterns"],
    ["response", "fixedDelayMilliseconds"],
    ["response", "transformers"],
  ]) {
    const pick = (m: Mapping) =>
      path.reduce<unknown>((value, key) => (value as Record<string, unknown>)[key], m);
    expect(JSON.stringify(pick(saved))).toBe(JSON.stringify(pick(original)));
  }
  expect((response.headers as Record<string, unknown>)["Set-Cookie"]).toEqual(["a=1", "b=2"]);
  expect(JSON.stringify(saved)).toBe(JSON.stringify(expected));
  expect((original.response as Record<string, unknown>).status).toBe(200); // the input is not mutated
});

it("applySwitchesTheUrlField", () => {
  const { form } = toForm({ request: { method: "GET", url: "/a?b=1" }, response: { status: 200 } });
  const saved = applyForm(
    { request: { method: "GET", url: "/a?b=1" }, response: { status: 200 } },
    { ...form, urlKind: "urlPathPattern", url: "/a/.*" },
  );
  expect(saved.request).toEqual({ method: "GET", urlPathPattern: "/a/.*" });
});

it("applyChoosesJsonBodyOrBody", () => {
  const base: Mapping = { request: {}, response: { status: 200, body: "old" } };
  const { form } = toForm(base);
  expect((applyForm(base, { ...form, body: '{"a":1}' }).response as Mapping).jsonBody).toEqual({ a: 1 });
  expect(applyForm(base, { ...form, body: '{"a":1}' }).response).not.toHaveProperty("body");
  const text = applyForm({ request: {}, response: { jsonBody: { a: 1 } } }, { ...form, body: "plain text" });
  expect(text.response).toEqual({ body: "plain text" });
  expect(applyForm(base, { ...form, body: "" }).response).toEqual({ status: 200 });
  expect(applyForm({ name: "x", request: {}, response: {} }, { ...form, name: "" })).not.toHaveProperty(
    "name",
  );
});

it("fromRequestUsesTheExactUrl", () => {
  const details = {
    summary: { id: "r", loggedAt: "2026-12-16T10:00:00Z", method: "GET", url: "/nope?q=1", status: 404 },
  } as RequestDetails;
  expect(fromRequest(details)).toEqual({
    request: { method: "GET", url: "/nope?q=1" },
    response: { status: 200 },
  });
});

it("bodyIsLockedForBodyFiles", () => {
  expect(bodyLocked({ response: { bodyFileName: "a.json" } })).toBe(true);
  expect(bodyLocked({ response: { base64Body: "AAAA" } })).toBe(true);
  expect(bodyLocked({ response: { body: "x" } })).toBe(false);
  const base: Mapping = { response: { status: 200, bodyFileName: "a.json" } };
  const saved = applyForm(base, { ...toForm(base).form, status: 201, body: "ignored" });
  expect(saved.response).toEqual({ status: 201, bodyFileName: "a.json" });
});

it("applyLeavesAnUntouchedTextBodyAlone", () => {
  for (const body of ['{"id":1}', "42", "null", "  ", "12345678901234567890", '{ "a" :  1 }']) {
    const original: Mapping = { request: { method: "GET", url: "/x" }, response: { status: 200, body } };
    const { form } = toForm(original);

    expect(applyForm(original, form)).toEqual(original); // opening the JSON tab changes nothing
    const saved = applyForm(original, { ...form, status: 201 });
    expect(saved.response).toEqual({ status: 201, body });
  }
});

it("applyLeavesOtherUntouchedFieldsAlone", () => {
  const original: Mapping = { response: { status: 200, headers: { a: "1" } } };
  const saved = applyForm(original, toForm(original).form);
  expect(JSON.stringify(saved)).toBe(JSON.stringify(original));
});
