import { useEffect, useState } from "react";

export type Density = "comfortable" | "compact";
export const DENSITY_KEY = "stackemu.density";

export function storedDensity(): Density {
  return localStorage.getItem(DENSITY_KEY) === "compact" ? "compact" : "comfortable";
}

/** The density choice, kept in localStorage and on <html data-density>. */
export function useDensity(): [Density, (density: Density) => void] {
  const [density, setDensity] = useState<Density>(storedDensity);
  useEffect(() => {
    document.documentElement.dataset.density = density;
    localStorage.setItem(DENSITY_KEY, density);
  }, [density]);
  return [density, setDensity];
}
