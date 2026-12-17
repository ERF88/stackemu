import { expect, it } from "vitest";
import { mockLabel, mockPath, newMockPath, requestPath } from "./api";

const mock = { id: "m1", method: "GET", url: "/orders", urlKind: "url", status: 200, fromFolder: false };

it("mockLabelPrefersTheName", () => {
  expect(mockLabel({ ...mock, name: "List orders" })).toBe("List orders");
  expect(mockLabel(mock)).toBe("GET /orders");
  expect(mockLabel({ ...mock, name: "" })).toBe("GET /orders");
});

it("pathsEncodeIds", () => {
  expect(mockPath("a/b#1")).toBe("/services/wiremock/mocks/a%2Fb%231");
  expect(requestPath("r 1")).toBe("/services/wiremock/requests/r%201");
  expect(newMockPath()).toEqual({ to: "/services/wiremock/mocks/new" });
  expect(newMockPath("r/1")).toEqual({ to: "/services/wiremock/mocks/new", search: { from: "r/1" } });
});
