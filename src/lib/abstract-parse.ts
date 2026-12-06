/* Free, rule-based reader for abstract files in any language. Used before (and often instead of) AI. */
import { countWords } from "./abstract-rules";
import { splitNames } from "./abstract-import";

export type ParsedAbstract = { title: string; authors: { name: string; affiliation: string; email: string }[]; abstract: string; keywords: string[]; figureCaption: string };

const ABS = /^\s*(abstract|summary|synopsis|सारांश|शोध[\s-]*सार(?:ांश)?|सार|संक्षेपिका|ಸಾರಾಂಶ|சுருக்கம்|సారాంశం|সারসংক্ষেপ|সারাংশ|સારાંશ|ਸਾਰ|സംഗ്രഹം|ملخص|resumen|résumé|zusammenfassung)\s*[:：\-–—.]?\s*(.*)$/i;
const KEY = /^\s*(key\s*-?\s*words?|index\s*terms|मुख्य\s*शब्द|कुंजी\s*शब्द|बीज\s*शब्द|मूल\s*शब्द|सूचक\s*शब्द|मुख्य\s*बिंदु|কীওয়ার্ড|मुख्यशब्द|palabras\s*clave|mots[-\s]*clés)\s*[:：\-–—.]?\s*(.*)$/i;
const STOP = /^\s*(\d+[.)]?\s*)?(introduction|भूमिका|प्रस्तावना|परिचय|background|methodology|references|सन्दर्भ|संदर्भ)\b/i;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;

export function parseAbstractText(raw: string): ParsedAbstract {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const absIdx = lines.findIndex((l) => ABS.test(l) && (l.match(ABS)?.[1]?.length ?? 0) > 0);
  const keyIdx = lines.findIndex((l) => KEY.test(l));
  const email = raw.match(EMAIL)?.[0] ?? "";
  let abstract = "";
  if (absIdx >= 0) {
    const first = (lines[absIdx] ?? "").match(ABS)?.[2] ?? "";
    const body: string[] = first ? [first] : [];
    for (let i = absIdx + 1; i < lines.length; i++) { const l = lines[i] ?? ""; if (i === keyIdx || KEY.test(l) || STOP.test(l)) break; body.push(l); }
    abstract = body.join(" ");
  } else {
    abstract = [...lines].sort((a, b) => countWords(b) - countWords(a))[0] ?? "";
  }
  const keywords = keyIdx >= 0 ? ((lines[keyIdx] ?? "").match(KEY)?.[2] ?? "").split(/[,;،।|]/).map((k) => k.trim().replace(/[.]$/, "")).filter(Boolean).slice(0, 5) : [];
  const head = lines.slice(0, absIdx >= 0 ? absIdx : 4).filter((l) => !KEY.test(l) && countWords(l) < 40);
  const title = head[0] ?? "";
  const rest = head.slice(1).filter((l) => !EMAIL.test(l) || l.replace(EMAIL, "").trim().length > 2).map((l) => l.replace(EMAIL, "").replace(/[,;:\s]+$/, "").trim()).filter(Boolean);
  // "A, B and C" on the author line is three people, in that order. The institution and email found belong to the first.
  const names = rest[0] ? splitNames(rest[0]) : [];
  const authors = (names.length ? names : rest[0] ? [rest[0]] : []).slice(0, 11).map((name, i) => ({ name: name.slice(0, 120), affiliation: i === 0 ? (rest[1] ?? "").slice(0, 200) : "", email: i === 0 ? email : "" }));
  const fig = raw.match(/^\s*((?:fig(?:ure)?|चित्र|आरेख|graph)\.?\s*\d+[^\n]{0,250})/im)?.[1] ?? "";
  return { title: title.slice(0, 300), authors, abstract: abstract.slice(0, 6000), keywords, figureCaption: fig.trim() };
}

/** Good enough to skip AI: a title and a real abstract body. */
export function isConfident(p: ParsedAbstract): boolean {
  const w = countWords(p.abstract);
  return p.title.length >= 5 && w >= 30 && p.title !== p.abstract;
}
