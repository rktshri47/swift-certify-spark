export type Language = { code: string; name: string; native: string; rtl?: boolean };

export const LANGUAGES: Language[] = [
  { code: "en", name: "English", native: "English" },
  { code: "hi", name: "Hindi", native: "हिन्दी" },
  { code: "ar", name: "Arabic", native: "العربية", rtl: true },
  { code: "bn", name: "Bengali", native: "বাংলা" },
  { code: "gu", name: "Gujarati", native: "ગુજરાતી" },
  { code: "mr", name: "Marathi", native: "मराठी" },
  { code: "ta", name: "Tamil", native: "தமிழ்" },
  { code: "te", name: "Telugu", native: "తెలుగు" },
  { code: "kn", name: "Kannada", native: "ಕನ್ನಡ" },
  { code: "ml", name: "Malayalam", native: "മലയാളം" },
  { code: "pa", name: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "or", name: "Odia", native: "ଓଡ଼ିଆ" },
  { code: "as", name: "Assamese", native: "অসমীয়া" },
  { code: "ur", name: "Urdu", native: "اردو", rtl: true },
  { code: "sa", name: "Sanskrit", native: "संस्कृतम्" },
  { code: "ne", name: "Nepali", native: "नेपाली" },
  { code: "fr", name: "French", native: "Français" },
  { code: "es", name: "Spanish", native: "Español" },
  { code: "de", name: "German", native: "Deutsch" },
];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [string, ...string[]];
/** A certificate carries at most two languages, so nothing in the app offers more. */
export const MAX_LANGUAGES = 2;
export const FALLBACK_LANGUAGES = ["en", "hi"];
export const langInfo = (code: string): Language => LANGUAGES.find((l) => l.code === code) ?? { code, name: code, native: code };

function clean(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.filter((c): c is string => typeof c === "string" && LANGUAGES.some((l) => l.code === c));
  return out.length ? [...new Set(out)].slice(0, MAX_LANGUAGES) : null;
}

/** Organization choice, else platform default, else built-in fallback. */
export function resolveLanguages(orgLanguages: unknown, platformLanguages: unknown): string[] {
  return clean(orgLanguages) ?? clean(platformLanguages) ?? FALLBACK_LANGUAGES;
}

/** Languages a name can be auto-written in (non-Latin scripts). */
export const NAME_LANGUAGES = LANGUAGES.filter((l) => !["en", "fr", "es", "de"].includes(l.code));
