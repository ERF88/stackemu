/** The color pairs the UI puts together, with the contrast each must reach (WCAG 2.2). */
export type ContrastPair = { name: string; fg: string; bg: string; min: 4.5 | 3; theme: "light" | "dark" };

const light = {
  background: "#fbfbfc",
  surface: "#ffffff",
  surfaceMuted: "#f0f0f3",
  borderStrong: "#7c7f89",
  text: "#1c2024",
  textMuted: "#60646c",
  accent: "#4f46e5",
  accentSolid: "#4f46e5",
  accentForeground: "#ffffff",
  accentText: "#4f46e5",
  success: "#166534",
  successBg: "#dcfce7",
  warning: "#92400e",
  warningBg: "#fef3c7",
  danger: "#991b1b",
  dangerBg: "#fee2e2",
};

const dark: typeof light = {
  background: "#111113",
  surface: "#18191b",
  surfaceMuted: "#212225",
  borderStrong: "#696e77",
  text: "#edeef0",
  textMuted: "#b0b4ba",
  accent: "#6366f1",
  accentSolid: "#4f46e5",
  accentForeground: "#ffffff",
  accentText: "#a5b4fc",
  success: "#86efac",
  successBg: "#052e16",
  warning: "#fbbf24",
  warningBg: "#451a03",
  danger: "#fca5a5",
  dangerBg: "#450a0a",
};

const pairs = (theme: "light" | "dark", c: typeof light): ContrastPair[] => [
  ...(["background", "surface", "surfaceMuted"] as const).flatMap((bg) => [
    { name: `text on ${bg}`, fg: c.text, bg: c[bg], min: 4.5 as const, theme },
    { name: `muted text on ${bg}`, fg: c.textMuted, bg: c[bg], min: 4.5 as const, theme },
    { name: `link on ${bg}`, fg: c.accentText, bg: c[bg], min: 4.5 as const, theme },
    { name: `accent indicator on ${bg}`, fg: c.accent, bg: c[bg], min: 3 as const, theme },
    { name: `strong border on ${bg}`, fg: c.borderStrong, bg: c[bg], min: 3 as const, theme },
  ]),
  { name: "button text", fg: c.accentForeground, bg: c.accentSolid, min: 4.5, theme },
  { name: "success badge", fg: c.success, bg: c.successBg, min: 4.5, theme },
  { name: "warning badge", fg: c.warning, bg: c.warningBg, min: 4.5, theme },
  { name: "danger badge", fg: c.danger, bg: c.dangerBg, min: 4.5, theme },
  { name: "danger text", fg: c.danger, bg: c.background, min: 4.5, theme },
];

export const contrastPairs: ContrastPair[] = [...pairs("light", light), ...pairs("dark", dark)];
