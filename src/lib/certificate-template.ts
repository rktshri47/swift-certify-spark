import { z } from "zod";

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
});

export const logoSchema = z.object({
  ...point,
  size: z.number().min(0.03).max(0.4), // width as a fraction of the page width
  label: z.string().trim().max(80),
  imageUrl: z.string().max(500),
});
export type LogoItem = z.infer<typeof logoSchema>;

/** A role's own background (preset or upload) and optional title; everything else follows the main design. */
export const roleDesignSchema = z.object({
  backgroundUrl: z.string().max(500).nullable(),
  heading: z.string().max(80).optional(),
});
export type RoleDesign = z.infer<typeof roleDesignSchema>;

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
  /** Language of the certificate's ready-made text: "en", "hi", or "hi+en" (bilingual). */
  certLanguage: z.string().max(12).default("en"),
  /** Change the sentence automatically for presenters, winners, guests etc. */
  smartCitation: z.boolean().default(true),
  /** Certificate title, e.g. "Certificate of Participation". Empty = design's own title. */
  heading: z.string().max(80).optional(),
  /** Line under the title, e.g. "In association with …". */
  subtitle: z.string().max(160).optional(),
  /** Optional position/size/font overrides for title and subtitle (Stage 3). */
  headingStyle: z.object({ ...point, scale: z.number().min(0.4).max(1.6), font: fontKey.optional() }).optional(),
  subtitleStyle: z.object({ ...point, scale: z.number().min(0.4).max(1.6), font: fontKey.optional() }).optional(),
  /** Which saved event details the common certificate shows (Stage 1 ticks). */
  /** Final design is locked: no edits until unlocked. */
  locked: z.boolean().optional(),
  include: z.object({ event: z.boolean(), date: z.boolean(), venue: z.boolean(), organization: z.boolean(), partners: z.boolean() }).optional(),
  /** Own look per certificate role (e.g. gold design for winners). Roles not listed use the main design. */
  roleDesigns: z.record(z.string().max(30), roleDesignSchema).refine((r) => Object.keys(r).length <= 12).optional(),
});
export type NameMode = "english_only" | "bilingual" | "local_only";
export function certificateName(mode: NameMode | undefined, english: string, local: string | null | undefined): string {
  const l = local?.trim();
  if (mode === "english_only" || !l) return english;
  if (mode === "local_only") return l;
  return `${english} · ${l}`;
}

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

/** The template as one role sees it: its own background/title if set, the main design otherwise. */
export function designForRole(t: CertificateTemplate, role: string | null | undefined): CertificateTemplate {
  const d = role ? t.layout.roleDesigns?.[role] : undefined;
  if (!d || (!d.backgroundUrl && !d.heading?.trim())) return t;
  const p = presetFromRef(d.backgroundUrl);
  const layout = { ...t.layout, heading: d.heading?.trim() ? d.heading : t.layout.heading };
  // A preset brings its own ink, so the name stays readable on it.
  if (p) { layout.name = { ...layout.name, color: p.ink, font: p.nameFont }; layout.secondary = { ...layout.secondary, color: p.muted, font: p.bodyFont }; }
  return { ...t, backgroundUrl: d.backgroundUrl ?? t.backgroundUrl, layout };
}
