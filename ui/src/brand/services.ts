import type { ComponentType, SVGProps } from "react";

/** How a service is recognized in the UI: its mark, colors, and where the mark comes from. */
export type ServiceBrand = {
  id: string;
  label: string;
  color: { light: string; dark: string };
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Where the icon comes from, e.g. "Simple Icons 15.x (apachekafka)" or "StackEmu (own mark)". */
  source: string;
  license: string;
};

/**
 * The single registry of service marks. Each service module adds its entry when it ships (M1+);
 * README.md beside this file records the license review behind each one.
 */
export const serviceBrands: Record<string, ServiceBrand> = {};

export function brandFor(id: string): ServiceBrand | undefined {
  return serviceBrands[id];
}
