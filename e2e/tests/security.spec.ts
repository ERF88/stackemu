import { expect, test } from "@playwright/test";
import { stacks } from "../stacks";

test("foreignHostIsForbidden", async ({ request }) => {
  const response = await request.get(`${stacks.empty.url}/api/v1/platform`, { headers: { Host: "evil.example" } });
  expect(response.status()).toBe(403);
  expect(response.headers()["content-type"]).toContain("application/problem+json");
});

test("crossOriginMutationIsForbidden", async ({ request }) => {
  const response = await request.post(`${stacks.empty.url}/api/v1/platform/reload`, {
    headers: { Origin: "http://evil.example" },
    data: {},
  });
  expect(response.status()).toBe(403);
});
