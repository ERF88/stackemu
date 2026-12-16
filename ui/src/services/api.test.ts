import { afterEach, expect, it } from "vitest";
import i18n from "@/i18n";
import { toProblem } from "./api";

afterEach(() => i18n.changeLanguage("en"));

it("putsTheTranslatedKindBeforeTheDetail", async () => {
  await i18n.changeLanguage("pt-BR");
  expect(toProblem({ type: "urn:stackemu:problem:conflict", detail: "Queue exists" })).toBe(
    "Conflita com o que já existe. Queue exists",
  );
  await i18n.changeLanguage("en");
  expect(toProblem({ type: "urn:stackemu:problem:invalid-request", detail: "Name is blank" })).toBe(
    "Invalid request. Name is blank",
  );
});

it("anUnknownKindShowsOnlyTheDetail", () => {
  expect(toProblem({ type: "urn:stackemu:problem:teapot", detail: "short and stout" })).toBe(
    "short and stout",
  );
});

it("anErrorWithoutAKindShowsItsMessage", () => {
  expect(toProblem(new Error("Bucket is not empty"))).toBe("Bucket is not empty");
  expect(toProblem("offline")).toBe("offline");
});

it("aKindWithoutDetailShowsOnlyThePhrase", () => {
  expect(toProblem({ type: "urn:stackemu:problem:not-found" })).toBe("Not found.");
});
