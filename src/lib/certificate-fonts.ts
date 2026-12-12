/**
 * Certificate fonts load only when a certificate is drawn, never with the app shell,
 * so ordinary pages do not wait on fonts they never show.
 */
const DISPLAY = ["Noto Sans", "Noto Serif", "Noto Sans Devanagari", "Noto Serif Devanagari", "Cinzel", "Cinzel Decorative", "Great Vibes", "Rozha One", "Playfair Display"];
/** Script families are fetched only when the text actually contains that script. */
const SCRIPT_FAMILIES: [RegExp, string][] = [
  [/[\u0980-\u09FF]/, "Noto Sans Bengali"], [/[\u0B80-\u0BFF]/, "Noto Sans Tamil"], [/[\u0C00-\u0C7F]/, "Noto Sans Telugu"],
  [/[\u0C80-\u0CFF]/, "Noto Sans Kannada"], [/[\u0D00-\u0D7F]/, "Noto Sans Malayalam"], [/[\u0A80-\u0AFF]/, "Noto Sans Gujarati"],
  [/[\u0A00-\u0A7F]/, "Noto Sans Gurmukhi"], [/[\u0B00-\u0B7F]/, "Noto Sans Oriya"], [/[\u0600-\u06FF]/, "Noto Naskh Arabic"],
];
const HREF = "https://fonts.googleapis.com/css2?family=Noto+Serif:wght@400;600;700&family=Noto+Serif+Devanagari:wght@400;600;700&family=Noto+Sans:wght@400;600;700&family=Noto+Sans+Bengali:wght@600;700&family=Noto+Sans+Tamil:wght@600;700&family=Noto+Sans+Telugu:wght@600;700&family=Noto+Sans+Kannada:wght@600;700&family=Noto+Sans+Malayalam:wght@600;700&family=Noto+Sans+Gujarati:wght@600;700&family=Noto+Sans+Gurmukhi:wght@600;700&family=Noto+Sans+Oriya:wght@600;700&family=Noto+Naskh+Arabic:wght@600;700&family=Cinzel:wght@500;700&family=Cinzel+Decorative:wght@700&family=Great+Vibes&family=Rozha+One&family=Playfair+Display:ital,wght@0,600;0,700;1,500&display=swap";

export function certificateFontFamilies(text: string) {
  return [...DISPLAY, ...SCRIPT_FAMILIES.filter(([re]) => re.test(text)).map(([, family]) => family)];
}

let sheet: Promise<void> | null = null;
function stylesheet() {
  sheet ??= new Promise<void>((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet"; link.href = HREF;
    link.onload = () => resolve(); link.onerror = () => { sheet = null; resolve(); };
    document.head.appendChild(link);
  });
  return sheet;
}

/** Resolves once the fonts this text needs are ready to draw; never blocks longer than a few seconds. */
export async function ensureCertificateFonts(text: string) {
  if (typeof document === "undefined") return;
  const chars = [...new Set(text)].join("");
  const work = stylesheet().then(() => Promise.allSettled(
    certificateFontFamilies(chars).flatMap((family) => ["400", "700", "italic 500"].map((style) => document.fonts.load(`${style} 20px '${family}'`, chars))),
  ));
  await Promise.race([work, new Promise((resolve) => setTimeout(resolve, 6000))]);
}
