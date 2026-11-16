export type Locale = "en" | "ko";

export const LOCALE_COOKIE = "bibibig_locale";
export const LOCALE_HEADER = "x-bibibig-locale";

export function isLocale(value: string | null | undefined): value is Locale {
  return value === "en" || value === "ko";
}

/** Default locale is English. Auto-detect (IP / Accept-Language) is disabled. */
export function inferLocale(): Locale {
  return "en";
}

export function resolveLocale(options: {
  cookie?: string | null;
  country?: string | null;
  acceptLanguage?: string | null;
}): Locale {
  if (isLocale(options.cookie)) return options.cookie;
  return "en";
}
