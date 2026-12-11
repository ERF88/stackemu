import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { service } from "@/testing/fixtures";
import { renderWithProviders } from "@/testing/render";
import { ServiceCard } from "./ServiceCard";

it("showsTheImageWithoutItsDigestAndKeepsTheFullReferenceAtHand", async () => {
  const image = "apache/kafka:4.2.1@sha256:9916d60eca5d599550e2c320230808fda342124ba550bb4ac4ea8591803262a0";
  renderWithProviders(<ServiceCard service={service({ image })} />);

  expect(await screen.findByText("apache/kafka:4.2.1")).toHaveAttribute("title", image);
});
