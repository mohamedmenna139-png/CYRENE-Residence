"use client";

import { useLocale } from "@/lib/i18n/LocaleProvider";

export function LanguageSwitch({ className = "" }: { className?: string }) {
  const { locale, setLocale } = useLocale();

  return (
    <button
      type="button"
      onClick={() => setLocale(locale === "en" ? "ar" : "en")}
      className={`rounded-md border border-current/20 px-2.5 py-1 text-xs font-medium ${className}`}
    >
      {locale === "en" ? "العربية" : "English"}
    </button>
  );
}
