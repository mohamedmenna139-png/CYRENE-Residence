import type { Locale } from "./i18n/dictionaries";

/** Arabic month names with Latin digits, matching unit numbers and amounts. */
const tag = (locale: Locale) => (locale === "ar" ? "ar-EG-u-nu-latn" : "en-GB");

export const formatDate = (value: string | Date, locale: Locale) =>
  new Date(value).toLocaleDateString(tag(locale), { day: "numeric", month: "long", year: "numeric" });

export const formatTime = (value: string | Date, locale: Locale) =>
  new Date(value).toLocaleTimeString(tag(locale), { hour: "numeric", minute: "2-digit", hour12: true });

export const formatDateTime = (value: string | Date, locale: Locale) =>
  `${new Date(value).toLocaleDateString(tag(locale), { day: "numeric", month: "long" })}${locale === "ar" ? "، " : ", "}${formatTime(value, locale)}`;

export const formatMonth = (value: Date, locale: Locale) =>
  value.toLocaleDateString(tag(locale), { month: "long", year: "numeric" });
