import { z } from "zod";

const point = { x: z.number().min(0).max(1), y: z.number().min(0).max(1) };
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const signatureSchema = z.object({
  ...point,
  name: z.string().trim().max(80),
  title: z.string().trim().max(120),
  imageUrl: z.string().url().max(500).nullable(),
});

export const layoutSchema = z.object({
  name: z.object({ ...point, size: z.number().min(16).max(120), color }),
  secondary: z.object({ ...point, size: z.number().min(10).max(60), color, text: z.string().max(200) }),
  qr: z.object({ ...point, size: z.number().min(0.05).max(0.3) }),
  signatures: z.array(signatureSchema).max(3),
});

export type TemplateLayout = z.infer<typeof layoutSchema>;
export type CertificateTemplate = { orientation: "landscape" | "portrait"; backgroundUrl: string | null; layout: TemplateLayout };

export const defaultLayout: TemplateLayout = {
  name: { x: 0.5, y: 0.49, size: 58, color: "#17211d" },
  secondary: { x: 0.5, y: 0.57, size: 28, color: "#4e5b55", text: "for participating in {event}" },
  qr: { x: 0.87, y: 0.83, size: 0.085 },
  signatures: [],
};

export function parseLayout(value: unknown): TemplateLayout {
  const parsed = layoutSchema.safeParse(value);
  return parsed.success ? parsed.data : defaultLayout;
}
