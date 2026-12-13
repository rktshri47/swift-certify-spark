import { z } from "zod";

export const CERTIFICATE_PURPOSES = [
  { id: "participation", label: "Participation", example: "Weekly Music Programme", en: "Certificate of Participation", hi: "सहभागिता प्रमाण-पत्र", body: "for participating in {event}", bodyHi: "को {event} में सहभागिता हेतु" },
  { id: "appreciation", label: "Appreciation & honour", example: "Community Service Recognition", en: "Certificate of Appreciation", hi: "प्रशंसा प्रमाण-पत्र", body: "in appreciation of their contribution to {event}", bodyHi: "को {event} में योगदान के सम्मान में" },
  { id: "training", label: "Training & course", example: "Auto Mechanic Skill Training", en: "Certificate of Completion", hi: "प्रशिक्षण पूर्णता प्रमाण-पत्र", body: "for successfully completing {event}", bodyHi: "को {event} सफलतापूर्वक पूर्ण करने हेतु" },
  { id: "competition", label: "Competition & sports", example: "Annual Sports Meet", en: "Certificate of Achievement", hi: "उपलब्धि प्रमाण-पत्र", body: "for participating in {event}", bodyHi: "को {event} में सहभागिता हेतु" },
  { id: "membership", label: "Membership & committee", example: "Executive Committee 2026–28", en: "Membership Certificate", hi: "सदस्यता प्रमाण-पत्र", body: "in recognition of their membership of {event}", bodyHi: "को {event} की सदस्यता के प्रमाण स्वरूप" },
  { id: "other", label: "Other", example: "Certificate programme title", en: "Certificate", hi: "प्रमाण-पत्र", body: "in recognition of {event}", bodyHi: "को {event} के लिए यह प्रमाण-पत्र प्रदान किया जाता है" },
] as const;
export type CertificatePurpose = (typeof CERTIFICATE_PURPOSES)[number]["id"];
export function purposeFor(id: string) { return CERTIFICATE_PURPOSES.find((p) => p.id === id) ?? CERTIFICATE_PURPOSES[0]; }

export function isCertificateDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
const dateSchema = z.string().refine(isCertificateDate, "Choose a valid date.");
export const certificateBatchSchema = z.object({
  purpose: z.enum(["participation", "appreciation", "training", "competition", "membership", "other"]),
  issueDate: dateSchema,
  validUntil: dateSchema.nullable(),
}).refine((v) => !v.validUntil || v.validUntil >= v.issueDate, { message: "Valid until cannot be before the issue date.", path: ["validUntil"] });
export type CertificateBatch = z.infer<typeof certificateBatchSchema>;

/** Missing metadata means legacy rendering, never invented expiry or purpose. */
export function readCertificateBatch(content: unknown): CertificateBatch | null {
  if (!content || typeof content !== "object" || !("certificate_batch" in content)) return null;
  const parsed = certificateBatchSchema.safeParse(content.certificate_batch);
  return parsed.success ? parsed.data : null;
}
export function localCertificateToday(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function batchDateLines(batch: CertificateBatch, lang = "en"): string[] {
  const format = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return [lang === "hi" ? `जारी करने की तिथि: ${format(batch.issueDate)}` : `Issued on: ${format(batch.issueDate)}`,
    ...(batch.validUntil ? [lang === "hi" ? `वैधता: ${format(batch.validUntil)} तक` : `Valid until: ${format(batch.validUntil)}`] : [])];
}