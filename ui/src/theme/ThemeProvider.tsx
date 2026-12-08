import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { resolveTheme, storedTheme, THEME_KEY, type ThemeChoice } from "./theme";

type ThemeState = { choice: ThemeChoice; setChoice: (choice: ThemeChoice) => void };

const ThemeContext = createContext<ThemeState | null>(null);
const darkQuery = "(prefers-color-scheme: dark)";

/** Keeps the `dark` class on <html> in step with the user's choice and the system setting. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(storedTheme);

  useEffect(() => {
    const media = matchMedia(darkQuery);
    const apply = () =>
      document.documentElement.classList.toggle("dark", resolveTheme(choice, media.matches) === "dark");
    apply();
    localStorage.setItem(THEME_KEY, choice);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [choice]);

  return <ThemeContext value={{ choice, setChoice }}>{children}</ThemeContext>;
}

export function useTheme(): ThemeState {
  const state = useContext(ThemeContext);
  if (!state) throw new Error("useTheme needs a ThemeProvider");
  return state;
}
