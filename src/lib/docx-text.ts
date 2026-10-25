/* Font-aware Word (.docx) reader. Keeps every word exactly as the author typed it:
   only text set in an old Hindi font (Kruti Dev, Devlys…) is changed to standard Hindi;
   English words, numbers, symbols and equations stay untouched. */
import { krutiToUnicode } from "./legacy-hindi";

const LEGACY_FONT = /kruti|devlys|dev\s?lys|walkman|chanakya|gurudev|agra|krishna|shusha/i;
const SUP: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", n: "ⁿ", i: "ⁱ" };
const SUB: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎" };
const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const M = "http://schemas.openxmlformats.org/officeDocument/2006/math";

function script(t: string, map: Record<string, string>, mark: string) {
  return [...t].every((c) => map[c]) ? [...t].map((c) => map[c]).join("") : `${mark}(${t})`;
}

function runFont(r: Element, defFont: string) {
  const f = r.getElementsByTagNameNS(W, "rFonts")[0];
  return f?.getAttributeNS(W, "ascii") || f?.getAttributeNS(W, "hAnsi") || defFont;
}

/** Plain text of one Office Math (OMML) block, keeping powers, indices and fractions readable. */
function mathText(n: Element): string {
  const kids = () => Array.from(n.children).map((c) => mathText(c)).join("");
  if (n.namespaceURI !== M) return n.localName === "t" ? n.textContent ?? "" : kids();
  const part = (name: string) => { const e = Array.from(n.children).find((c) => c.localName === name); return e ? mathText(e) : ""; };
  switch (n.localName) {
    case "t": return n.textContent ?? "";
    case "sSup": return part("e") + script(part("sup"), SUP, "^");
    case "sSub": return part("e") + script(part("sub"), SUB, "_");
    case "sSubSup": return part("e") + script(part("sub"), SUB, "_") + script(part("sup"), SUP, "^");
    case "f": return `(${part("num")})/(${part("den")})`;
    case "rad": { const d = part("deg"); return (d ? `${d}` : "") + `√(${part("e")})`; }
    case "d": return `(${Array.from(n.children).filter((c) => c.localName === "e").map(mathText).join(", ")})`;
    case "nary": { const ch = n.getElementsByTagNameNS(M, "chr")[0]?.getAttributeNS(M, "val") || "∫"; return `${ch}${part("sub") ? script(part("sub"), SUB, "_") : ""}${part("sup") ? script(part("sup"), SUP, "^") : ""} ${part("e")}`; }
    case "rPr": case "ctrlPr": case "fPr": case "naryPr": case "sSupPr": case "sSubPr": case "dPr": case "radPr": return "";
    default: return kids();
  }
}

function walk(n: Element, defFont: string, out: { s: string; legacy: boolean }): void {
  for (const c of Array.from(n.children)) {
    if (c.namespaceURI === M && (c.localName === "oMath" || c.localName === "oMathPara")) { out.s += mathText(c); continue; }
    if (c.namespaceURI === W && c.localName === "r") {
      const font = runFont(c, defFont); const legacy = LEGACY_FONT.test(font);
      const va = c.getElementsByTagNameNS(W, "vertAlign")[0]?.getAttributeNS(W, "val");
      for (const p of Array.from(c.children)) {
        if (p.localName === "t") {
          let t = p.textContent ?? "";
          if (legacy) { t = krutiToUnicode(t); out.legacy = true; }
          if (va === "superscript") t = script(t, SUP, "^"); else if (va === "subscript") t = script(t, SUB, "_");
          out.s += t;
        } else if (p.localName === "tab") out.s += "\t";
        else if (p.localName === "br") out.s += "\n";
        else if (p.localName === "sym") { const code = parseInt(p.getAttributeNS(W, "char") || "", 16); if (code) out.s += String.fromCodePoint(code >= 0xf000 ? code - 0xf000 : code); }
      }
      continue;
    }
    walk(c, defFont, out);
    if (c.namespaceURI === W && c.localName === "p") out.s += "\n";
  }
}

/** Returns null if the file is not a readable .docx (caller falls back to the plain reader). */
export async function readDocx(buf: ArrayBuffer): Promise<{ text: string; converted: boolean } | null> {
  try {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(buf);
    const xml = await zip.file("word/document.xml")?.async("string"); if (!xml) return null;
    const styles = await zip.file("word/styles.xml")?.async("string");
    let defFont = "";
    if (styles) { const sd = new DOMParser().parseFromString(styles, "application/xml"); const f = sd.getElementsByTagNameNS(W, "rPrDefault")[0]?.getElementsByTagNameNS(W, "rFonts")[0]; defFont = f?.getAttributeNS(W, "ascii") || ""; }
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const body = doc.getElementsByTagNameNS(W, "body")[0]; if (!body) return null;
    const out = { s: "", legacy: false };
    walk(body, defFont, out);
    const text = out.s.replace(/\n{3,}/g, "\n\n").trim();
    return text ? { text: text.replace(/ाे/g, "ो").replace(/ाै/g, "ौ"), converted: out.legacy } : null;
  } catch { return null; }
}
