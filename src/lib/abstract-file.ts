// Reads an author's Word/PDF abstract in the browser. Free reader first; AI only when the event allows it.
import { extractAbstractFromFile } from "./abstract.functions";
import { normalizeText } from "./legacy-hindi";
import { isConfident, parseAbstractText, type ParsedAbstract } from "./abstract-parse";

export function fileToBase64(f: File): Promise<string> {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(f); });
}

export type FileRead = { ok: true; fields: ParsedAbstract; note: string } | { ok: false; message: string };

/** freeFirst (organizer's desk): a Word file the free reader understands is never sent to AI, so it costs nothing. */
export async function readAbstractFile(file: File, eventId: string, allowAi: boolean, freeFirst = false): Promise<FileRead> {
  if (file.size > 6_000_000) return { ok: false, message: "This file is too large (max 6 MB)." };
  const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  let note = "Filled from the file. Please check everything below before sending.";
  const payload: { eventId: string; pdfBase64?: string; text?: string } = { eventId };
  let local: ParsedAbstract | null = null;
  if (isPdf) {
    if (!allowAi) return { ok: false, message: "Please upload a Word (.docx) file for this event, or type the details." };
    payload.pdfBase64 = await fileToBase64(file);
  } else {
    // Font-aware reader: only old-Hindi-font text is changed; English, numbers and equations stay exactly as typed.
    const buf = await file.arrayBuffer();
    const n = (await import("@/lib/docx-text").then((m) => m.readDocx(buf))) ?? normalizeText((await (await import("mammoth")).extractRawText({ arrayBuffer: buf })).value);
    if (n.converted) note = "The old Hindi font was changed to standard Hindi. " + note;
    local = parseAbstractText(n.text);
    if (!allowAi || (freeFirst && isConfident(local))) return { ok: true, fields: local, note };
    payload.text = n.text;
  }
  // AI first (keeps the original language, never translates); free reader only as backup.
  const r = await extractAbstractFromFile({ data: payload }).catch(() => ({ ok: false as const, message: "AI is busy right now." }));
  if (r.ok) return { ok: true, fields: r.fields, note };
  if (local && (isConfident(local) || freeFirst)) return { ok: true, fields: local, note };
  return { ok: false, message: r.message };
}
