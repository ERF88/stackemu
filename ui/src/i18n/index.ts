import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import ptBR from "./pt-BR.json";

export type Language = "en" | "pt-BR";
export const LANGUAGE_KEY = "stackemu.lang";

/** A saved choice wins; otherwise any Portuguese browser gets pt-BR and everyone else English. */
export function detectLanguage(saved: string | null, browser: string): Language {
  if (saved === "en" || saved === "pt-BR") return saved;
  return browser.toLowerCase().startsWith("pt") ? "pt-BR" : "en";
}

export function setLanguage(language: Language) {
  localStorage.setItem(LANGUAGE_KEY, language);
  void i18n.changeLanguage(language);
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, "pt-BR": { translation: ptBR } },
  lng: detectLanguage(
    globalThis.localStorage?.getItem(LANGUAGE_KEY) ?? null,
    globalThis.navigator?.language ?? "en",
  ),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

export default i18n;
