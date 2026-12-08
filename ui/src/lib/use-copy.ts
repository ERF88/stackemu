import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

/** Copies text to the clipboard and returns a message for a live region, cleared after a moment. */
export function useCopy() {
  const { t } = useTranslation();
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2000);
    return () => clearTimeout(timer);
  }, [message]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage(t("connection.copied"));
    } catch {
      setMessage(t("connection.copyFailed"));
    }
  };

  return { copy, message };
}
