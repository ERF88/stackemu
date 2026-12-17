import { wcagContrast } from "culori";
import { describe, expect, it } from "vitest";
import { brandColor, brandFor, serviceBrands } from "./services";

const SURFACE = { light: "#ffffff", dark: "#18191b" };

describe("service brands", () => {
  it.each(Object.values(serviceBrands))("$id names its icon's source and license", (brand) => {
    expect(brand.source.trim()).not.toBe("");
    expect(brand.license.trim()).not.toBe("");
  });

  it.each(Object.values(serviceBrands))("$id colors stand out from the surface in both themes", (brand) => {
    expect(wcagContrast(brand.color.light, SURFACE.light)).toBeGreaterThanOrEqual(3);
    expect(wcagContrast(brand.color.dark, SURFACE.dark)).toBeGreaterThanOrEqual(3);
  });

  it("has no brand for an unknown service", () => {
    expect(brandFor("nope")).toBeUndefined();
  });
});

it("gives a branded service one theme-aware color and an unknown one none", () => {
  expect(brandColor("aws")).toBe("light-dark(#ea580c, #ea580c)");
  expect(brandColor("nope")).toBeUndefined();
});

it("gives Kafka its violet in light and a lighter one in dark", () => {
  expect(brandColor("kafka")).toBe("light-dark(#7c3aed, #a78bfa)");
});

it("gives RabbitMQ its amber in light and a lighter one in dark", () => {
  expect(brandColor("rabbitmq")).toBe("light-dark(#d97706, #fbbf24)");
});

it("gives WireMock its green in light and a lighter one in dark", () => {
  expect(brandColor("wiremock")).toBe("light-dark(#059669, #34d399)");
});
