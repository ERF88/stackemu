import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { MetricCard } from "./MetricCard";

it("drawsASparklineFromPoints", () => {
  const { container } = render(<MetricCard label="Rate" value={3} points={[1, 4, 2, 8]} />);

  const line = container.querySelector("svg[aria-hidden='true'] polyline");
  expect(line?.getAttribute("points")?.split(" ")).toHaveLength(4);
});

it("draws no sparkline from fewer than two points", () => {
  const { container } = render(<MetricCard label="Rate" value={3} points={[1]} />);

  expect(container.querySelector("svg")).toBeNull();
});
