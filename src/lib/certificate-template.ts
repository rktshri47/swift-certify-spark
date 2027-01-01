import { z } from "zod";
import { pictureFitSchema } from "./picture-fit";

const point = { x: z.number().min(0).max(1), y: z.number().min(0).max(1) };
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

/** Every Indian script, so a name in any chosen language prints correctly. */
const SCRIPTS = "'Noto Sans Devanagari', 'Noto Sans Bengali', 'Noto Sans Tamil', 'Noto Sans Telugu', 'Noto Sans Kannada', 'Noto Sans Malayalam', 'Noto Sans Gujarati', 'Noto Sans Gurmukhi', 'Noto Sans Oriya', 'Noto Naskh Arabic', 'Noto Nastaliq Urdu'";
export const FONT_CHOICES = {
  sans: { label: "Clean (Noto Sans)", stack: `'Noto Sans', ${SCRIPTS}, sans-serif` },
  serif: { label: "Classic (Noto Serif)", stack: `'Noto Serif', 'Noto Serif Devanagari', ${SCRIPTS}, serif` },
  cinzel: { label: "Royal (Cinzel)", stack: `'Cinzel', 'Noto Serif Devanagari', ${SCRIPTS}, serif` },
  playfair: { label: "Elegant (Playfair)", stack: `'Playfair Display', 'Noto Serif Devanagari', ${SCRIPTS}, serif` },
  decorative: { label: "Grand (Cinzel Decorative)", stack: `'Cinzel Decorative', 'Rozha One', ${SCRIPTS}, serif` },
  script: { label: "Artistic script (Great Vibes)", stack: `'Great Vibes', 'Rozha One', ${SCRIPTS}, cursive` },
  rozha: { label: "Bold Hindi (Rozha One)", stack: `'Rozha One', 'Playfair Display', ${SCRIPTS}, serif` },
} as const;
export type FontKey = keyof typeof FONT_CHOICES;
const fontKey = z.enum(["sans", "serif", "cinzel", "playfair", "decorative", "script", "rozha"]);

export const signatureSchema = z.object({
  ...point,
  name: z.string().trim().max(80),
  title: z.string().trim().max(120),
  imageUrl: z.string().max(500).nullable(),
  scale: z.number().min(0.6).max(1.5).optional(), // absent on older designs = normal size
});

/** How big one signature (picture, line, name and designation together) prints; older designs have no value and stay at normal size. */
export function signatureScale(sig: { scale?: number | undefined }): number {
  const v = sig.scale;
  return typeof v === "number" && Number.isFinite(v) ? Math.min(1.5, Math.max(0.6, v)) : 1;
}

export const logoSchema = z.object({
  ...point,
  size: z.number().min(0.03).max(0.4), // width as a fraction of the page width
  label: z.string().trim().max(80),
  imageUrl: z.string().max(500),
});
export type LogoItem = z.infer<typeof logoSchema>;

export const layoutSchema = z.object({
  name: z.object({ ...point, size: z.number().min(16).max(120), color, font: fontKey.optional() }),
  secondary: z.object({ ...point, size: z.number().min(10).max(60), color, text: z.string().max(400), font: fontKey.optional() }),
  qr: z.object({ ...point, size: z.number().min(0.05).max(0.3) }),
  signatures: z.array(signatureSchema).max(3),
  logos: z.array(logoSchema).max(6).default([]),
  /** How the name is printed: English only, English + chosen language, or chosen language only. */
  nameMode: z.enum(["english_only", "bilingual", "local_only"]).default("bilingual"),
  /** Language the name is auto-written in for this event's certificate. */
  nameLanguage: z.string().min(2).max(5).default("hi"),
  /** Which name comes first when both are printed. Absent on older designs = English first, so they never change. */
  nameOrder: z.enum(["english_first", "local_first"]).optional(),
  /** Language of the certificate's ready-made text: "en", "hi", or "hi+en" (bilingual). */
  certLanguage: z.string().max(12).default("en"),
  /** Change the sentence automatically for presenters, winners, guests etc. */
  smartCitation: z.boolean().default(true),
  /** Absent on older saved designs: do not alter their certificate wording. */
  personalDetails: z.boolean().optional(),
  /** What prints about the person's group; absent on older designs = nothing. */
  groupDisplay: z.enum(["off", "name", "name_role"]).optional(),
  /** Certificate title, e.g. "Certificate of Participation". Empty = design's own title. */
  heading: z.string().max(80).optional(),
  /** Line under the title, e.g. "In association with …". */
  subtitle: z.string().max(160).optional(),
  /** Optional position/size/font overrides for title and subtitle (Stage 3). */
  headingStyle: z.object({ ...point, scale: z.number().min(0.4).max(1.6), font: fontKey.optional() }).optional(),
  subtitleStyle: z.object({ ...point, scale: z.number().min(0.4).max(1.6), font: fontKey.optional() }).optional(),
  /** Where the ID line prints. Absent on older designs = at the paper edge, exactly as before. */
  footer: z.literal("inside").optional(),
  /** How an uploaded or AI picture fills the page. Absent on older designs = stretched to the page, exactly as before. */
  backgroundFit: pictureFitSchema.optional(),
  /** Which saved event details the common certificate shows (Stage 1 ticks). */
  /** Final design is locked: no edits until unlocked. */
  locked: z.boolean().optional(),
  include: z.object({ event: z.boolean(), date: z.boolean(), venue: z.boolean(), organization: z.boolean(), partners: z.boolean() }).optional(),
});
export type NameMode = "english_only" | "bilingual" | "local_only";
export type NameOrder = "english_first" | "local_first";
export function certificateName(mode: NameMode | undefined, english: string, local: string | null | undefined, order?: NameOrder): string {
  const l = local?.trim();
  if (mode === "english_only" || !l) return english;
  if (mode === "local_only") return l;
  return order === "local_first" ? `${l} · ${english}` : `${english} · ${l}`;
}

/** How the name prints for a chosen certificate language: "en", "hi", "hi+en" or "en+hi". The first language comes first. */
export function nameSettingsFor(certLanguage: string | undefined): { nameMode: NameMode; nameOrder: NameOrder; nameLanguage?: string } {
  const parts = (certLanguage || "en").split("+");
  const local = parts.find((c) => c !== "en");
  if (!local) return { nameMode: "english_only", nameOrder: "english_first" };
  if (parts.length === 1) return { nameMode: "local_only", nameOrder: "local_first", nameLanguage: local };
  return { nameMode: "bilingual", nameOrder: parts[0] === "en" ? "english_first" : "local_first", nameLanguage: local };
}

const SAMPLE_LOCAL_NAMES: Record<string, string> = {
  hi: "आरव शर्मा", mr: "आरव शर्मा", sa: "आरव शर्मा", ne: "आरव शर्मा", bn: "আরভ শর্মা", as: "আৰৱ শৰ্মা", gu: "આરવ શર્મા", ta: "ஆரவ் சர்மா",
  te: "ఆరవ్ శర్మ", kn: "ಆರವ್ ಶರ್ಮಾ", ml: "ആരവ് ശർമ്മ", pa: "ਆਰਵ ਸ਼ਰਮਾ", or: "ଆରଭ ଶର୍ମା", ur: "آرو شرما", ar: "آراف شارما",
};
/** The sample person's name in the certificate's own language, so the preview never shows the wrong script. */
export const sampleLocalName = (language: string | undefined) => SAMPLE_LOCAL_NAMES[language ?? "hi"] ?? null;

export type TemplateLayout = z.infer<typeof layoutSchema>;
export type CertificateTemplate = { orientation: "landscape" | "portrait"; backgroundUrl: string | null; layout: TemplateLayout };

export const defaultLayout: TemplateLayout = {
  name: { x: 0.5, y: 0.49, size: 58, color: "#17211d", font: "serif" },
  secondary: { x: 0.5, y: 0.57, size: 28, color: "#4e5b55", text: "for participating in {event}", font: "serif" },
  qr: { x: 0.87, y: 0.8, size: 0.085 },
  signatures: [],
  logos: [],
  nameMode: "bilingual",
  nameLanguage: "hi",
  certLanguage: "en",
  smartCitation: true,
};

export function parseLayout(value: unknown): TemplateLayout {
  const parsed = layoutSchema.safeParse(value);
  return parsed.success ? parsed.data : defaultLayout;
}

/** Built-in designs drawn in code, so they are crisp at any print size and cost nothing. */
export type PresetTheme = {
  id: string; label: string; description: string;
  paper: [string, string]; frame: string; accent: string; ink: string; muted: string;
  heading: string; style: "double" | "band" | "minimal" | "heritage" | "crest" | "silver";
  nameFont: FontKey; bodyFont: FontKey;
};

export const PRESET_THEMES: PresetTheme[] = [
  { id: "royal-gold", label: "Royal Gold Academic", description: "Gold double frame on ivory, for convocations and formal honours.", paper: ["#fffaf0", "#f4e8cc"], frame: "#b08a3e", accent: "#d4af37", ink: "#2b2116", muted: "#6b5a3e", heading: "Certificate of Achievement", style: "double", nameFont: "cinzel", bodyFont: "serif" },
  { id: "corporate-navy", label: "Corporate Navy", description: "Navy side band with gold rule, for summits and workshops.", paper: ["#ffffff", "#eef2f8"], frame: "#14284b", accent: "#c9a24b", ink: "#14284b", muted: "#4a5a75", heading: "Certificate of Participation", style: "band", nameFont: "playfair", bodyFont: "sans" },
  { id: "modern-minimal", label: "Modern Minimalist", description: "Clean white page with one bold accent line.", paper: ["#ffffff", "#ffffff"], frame: "#1f6f5c", accent: "#1f6f5c", ink: "#17211d", muted: "#5b6862", heading: "Certificate", style: "minimal", nameFont: "sans", bodyFont: "sans" },
  { id: "vedic-heritage", label: "Bharatiya Heritage", description: "Saffron and maroon ornate frame, lovely with Hindi names.", paper: ["#fff8ec", "#fbe7c6"], frame: "#7a1f1f", accent: "#e07b16", ink: "#3d1410", muted: "#7a4a2a", heading: "प्रमाण पत्र · Certificate", style: "heritage", nameFont: "serif", bodyFont: "serif" },
  { id: "university-crest", label: "University Crest", description: "Deep green frame with a seal, for schools and colleges.", paper: ["#fdfcf7", "#eef1e6"], frame: "#1d4a35", accent: "#b8954a", ink: "#13261c", muted: "#4d5f53", heading: "Certificate of Merit", style: "crest", nameFont: "playfair", bodyFont: "serif" },
  { id: "global-silver", label: "Global Silver", description: "Cool silver frame, ideal for webinars and online events.", paper: ["#ffffff", "#eef0f3"], frame: "#7b8794", accent: "#3b4a5c", ink: "#1e2833", muted: "#5d6b7a", heading: "Certificate of Participation", style: "silver", nameFont: "serif", bodyFont: "sans" },
];

export const PRESET_PREFIX = "preset:";
export const presetFromRef = (ref: string | null | undefined) =>
  ref && ref.startsWith(PRESET_PREFIX) ? PRESET_THEMES.find((p) => p.id === ref.slice(PRESET_PREFIX.length)) ?? null : null;

/** What the organizer's printer puts on the sheet. Downloads never pass this, so they are always complete. */
export type PrintOptions = { background: boolean; signatures: boolean };

/** The ready design a new certificate opens with, guessed from the event's name; the organizer can pick another. */
export function suggestPreset(eventTitle: string): string {
  const t = eventTitle.toLowerCase();
  const has = (...words: string[]) => words.some((w) => t.includes(w));
  if (has("webinar", "online", "virtual")) return "global-silver";
  if (has("convocation", "award", "felicitation", "samman", "सम्मान", "दीक्षांत")) return "royal-gold";
  if (has("cultural", "festival", "utsav", "mahotsav", "sanskrit", "heritage", "kavi", "उत्सव", "महोत्सव", "सांस्कृतिक")) return "vedic-heritage";
  if (has("sport", "tournament", "championship", "olympiad", "marathon", "hackathon", "league")) return "modern-minimal";
  if (has("summit", "workshop", "training", "conclave", "bootcamp", "expo")) return "corporate-navy";
  return "university-crest";
}

/** Background off = pre-printed paper: only the name, QR and ID are added (plus signature pictures if kept on). */
export function printParts(print?: PrintOptions) {
  const background = print?.background ?? true;
  return { background, wording: background, signatureImages: print?.signatures ?? true };
}

/**
 * How wide (as a fraction of the page) one signature's name and designation may be: up to its nearest
 * neighbour on the same row and the page edge, so signatures never run into each other.
 */
export function signatureTextWidth(all: { x: number; y: number }[], i: number): number {
  const me = all[i]; if (!me) return 0.3;
  const gaps = all.filter((o, j) => j !== i && Math.abs(o.y - me.y) < 0.1).map((o) => Math.abs(o.x - me.x) - 0.02).filter((g) => g > 0);
  const edge = 2 * Math.min(me.x, 1 - me.x) - 0.04;
  return Math.max(0.12, Math.min(0.5, edge, ...gaps));
}

/** Left-to-right places for one to three signatures. On a wide page three stay left of the QR in the corner; on a tall page the QR is below them. */
export function signatureSpread(count: number, index: number, tall = false): number {
  if (count <= 1) return 0.5;
  return (count === 2 ? [0.3, 0.7] : tall ? [0.22, 0.5, 0.78] : [0.2, 0.45, 0.7])[index] ?? 0.5;
}

/**
 * Only people saved in Settings sign a certificate. Drops every other name (for example speakers an
 * older version added by itself); if none is left, the first three saved signatures take their place.
 */
export function keepSavedSignatures<S extends { name: string; title: string; imageUrl: string | null; x: number; y: number }>(
  signatures: S[], saved: { name: string; title: string; imageUrl: string | null }[],
): { signatures: (S | { name: string; title: string; imageUrl: string | null; x: number; y: number })[]; removed: number } {
  const key = (v: { name: string }) => v.name.trim().toLowerCase();
  const kept = signatures.filter((s) => saved.some((g) => key(g) === key(s)));
  const removed = signatures.length - kept.length;
  if (!removed) return { signatures, removed: 0 };
  const next = kept.length ? kept : saved.slice(0, 3).map((g) => ({ name: g.name, title: g.title, imageUrl: g.imageUrl, x: 0.5, y: 0.82 }));
  return { signatures: next.map((s, i) => ({ ...s, x: signatureSpread(next.length, i) })), removed };
}
