import { type ClassValue, clsx } from "clsx";
import type { CSSProperties } from "react";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Sets the --service color for a subtree; the CSS falls back to the accent without one. */
export function serviceColor(color?: string): CSSProperties | undefined {
  return color ? ({ "--service": color } as CSSProperties) : undefined;
}
