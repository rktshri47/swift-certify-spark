/* Zero-cost, offline conversion of legacy Hindi fonts (Kruti Dev / Devlys, Remington layout) to Unicode.
   No AI and no network: a fixed lookup table plus two re-ordering rules (ि before, र्-reph after). */

const MAP: [string, string][] = [
  ["ñ", "॰"], ["Q+Z", "QZ+"], ["sas", "sa"], ["aa", "a"], [")Z", "र्द्ध"], ["ZZ", "Z"],
  ["‘", "\""], ["’", "\""], ["“", "'"], ["”", "'"],
  ["å", "०"], ["ƒ", "१"], ["„", "२"], ["…", "३"], ["†", "४"], ["‡", "५"], ["ˆ", "६"], ["‰", "७"], ["Š", "८"], ["‹", "९"],
  ["¶+", "फ़्"], ["d+", "क़"], ["[+k", "ख़"], ["[+", "ख़्"], ["x+", "ग़"], ["T+", "ज़्"], ["t+", "ज़"], ["M+", "ड़"], ["<+", "ढ़"], ["Q+", "फ़"], [";+", "य़"], ["j+", "ऱ"], ["u+", "ऩ"],
  ["Ùk", "त्त"], ["Ù", "त्त्"], ["Dr", "क्त"], ["–", "दृ"], ["—", "कृ"], ["é", "न्न"], ["™", "न्न्"],
  ["=kk", "=k"], ["f=k", "f="],
  ["à", "ह्न"], ["á", "ह्य"], ["â", "हृ"], ["ã", "ह्म"], ["ºz", "ह्र"], ["º", "ह्"], ["í", "द्द"], ["{k", "क्ष"], ["{", "क्ष्"], ["=", "त्र"], ["«", "त्र्"],
  ["Nî", "छ्य"], ["Vî", "ट्य"], ["Bî", "ठ्य"], ["Mî", "ड्य"], ["<î", "ढ्य"], ["|", "द्य"], ["K", "ज्ञ"], ["}", "द्व"], ["J", "श्र"],
  ["Vª", "ट्र"], ["Mª", "ड्र"], ["<ª", "ढ्र"], ["Nª", "छ्र"], ["Ø", "क्र"], ["Ý", "फ्र"], ["nzZ", "र्द्र"], ["æ", "द्र"], ["ç", "प्र"], ["Á", "प्र"], ["xz", "ग्र"], ["#", "रु"], [":", "रू"],
  ["v‚", "ऑ"], ["vks", "ओ"], ["vkS", "औ"], ["vk", "आ"], ["v", "अ"], ["b±", "ईं"], ["Ã", "ई"], ["bZ", "ई"], ["b", "इ"], ["m", "उ"], ["Å", "ऊ"], [",s", "ऐ"], [",", "ए"], ["_", "ऋ"],
  ["ô", "क्क"], ["d", "क"], ["Dk", "क"], ["D", "क्"], ["[k", "ख"], ["[", "ख्"], ["x", "ग"], ["Xk", "ग"], ["X", "ग्"], ["Ä", "घ"], ["?k", "घ"], ["?", "घ्"], ["³", "ङ"],
  ["p", "च"], ["Pk", "च"], ["P", "च्"], ["N", "छ"], ["t", "ज"], ["Tk", "ज"], ["T", "ज्"], [">", "झ"], ["÷", "झ्"], ["¥", "ञ"],
  ["ê", "ट्ट"], ["ë", "ट्ठ"], ["V", "ट"], ["B", "ठ"], ["ì", "ड्ड"], ["ï", "ड्ढ"], ["M", "ड"], ["<", "ढ"], [".k", "ण"], [".", "ण्"],
  ["r", "त"], ["Rk", "त"], ["R", "त्"], ["Fk", "थ"], ["F", "थ्"], [")", "द्ध"], ["n", "द"], ["/k", "ध"], ["èk", "ध"], ["/", "ध्"], ["Ë", "ध्"], ["è", "ध्"],
  ["u", "न"], ["Uk", "न"], ["U", "न्"], ["i", "प"], ["Ik", "प"], ["I", "प्"], ["Q", "फ"], ["¶", "फ्"], ["c", "ब"], ["Ck", "ब"], ["C", "ब्"], ["Hk", "भ"], ["H", "भ्"],
  ["e", "म"], ["Ek", "म"], ["E", "म्"], [";", "य"], ["¸", "य्"], ["j", "र"], ["y", "ल"], ["Yk", "ल"], ["Y", "ल्"], ["G", "ळ"], ["o", "व"], ["Ok", "व"], ["O", "व्"],
  ["'k", "श"], ["'", "श्"], ["\"k", "ष"], ["\"", "ष्"], ["l", "स"], ["Lk", "स"], ["L", "स्"], ["g", "ह"],
  ["È", "ीं"], ["z", "्र"], ["Ì", "द्द"], ["Í", "ट्ट"], ["Î", "ट्ठ"], ["Ï", "ड्ड"], ["Ñ", "कृ"], ["Ò", "भ"], ["Ó", "्य"], ["Ô", "ड्ढ"], ["Ö", "झ्"], ["Ü", "श्"], ["ä", "न्न"],
  ["‚", "ॉ"], ["¨", "ो"], ["ks", "ो"], ["©", "ौ"], ["kS", "ौ"], ["k", "ा"], ["h", "ी"], ["q", "ु"], ["w", "ू"], ["`", "ृ"], ["s", "े"], ["¢", "े"], ["S", "ै"],
  ["a", "ं"], ["¡", "ँ"], ["%", "ः"], ["W", "ॅ"], ["•", "ऽ"], ["·", "ऽ"], ["~", "्"], ["+", "़"],
  ["\\", "?"], ["^", "‘"], ["*", "’"], ["Þ", "“"], ["ß", "”"], ["(", ";"], ["¼", "("], ["½", ")"], ["¿", "{"], ["À", "}"], ["¾", "="], ["A", "।"], ["-", "."], ["&", "-"], ["Œ", "॰"], ["]", ","], ["@", "/"],
];

const C = "[\\u0915-\\u0939\\u0958-\\u095F]\\u093C?";
const CLUSTER = `(?:${C}्)*${C}`;
const MATRA = "[ािीुूृेैोौंँॅ]*";

/** Convert one Kruti Dev string to Unicode Devanagari. */
export function krutiToUnicode(input: string): string {
  let s = input;
  for (const [from, to] of MAP) s = s.split(from).join(to);
  // ि is typed before the consonant cluster in Kruti; move it after.
  s = s.replace(new RegExp(`f(${CLUSTER})`, "g"), "$1ि").replace(/f/g, "ि");
  // Reph (Z) is typed after the cluster + vowel signs; Unicode needs र् before.
  s = s.replace(new RegExp(`(${CLUSTER}${MATRA})Z`, "g"), "र्$1").replace(/Z/g, "र्");
  return s.replace(/ाे/g, "ो").replace(/ाै/g, "ौ").replace(/अो/g, "ओ").replace(/अौ/g, "औ").replace(/आे/g, "ओ").replace(/आै/g, "औ");
}

// Very common Hindi words as they appear when Kruti Dev text loses its font.
const KRUTI_WORDS = new Set(["esa", "dk", "dh", "ds", "gS", "gSa", "vkSj", "dks", "ls", ";g", "Fkk", "Fkh", "Fks", "Hkh", "fd", "rFkk", ",d", "ij", "gks", "gksrk", "gksrh", "djrs", "djuk", "fy,", "vf/kd", "lekt", "'kks/k", "v/;;u", "Hkkjr", "fo\"k;", "lkj", "izLrqr", "mÙkj", "ifjp;", "fu\"d\"kZ", "laca/k", ";s", "tks", "vius", "budk", "mUgksaus"]);
const ENGLISH_WORDS = new Set(["the", "of", "and", "in", "to", "is", "for", "with", "on", "this", "that", "are", "by", "an", "as", "from", "study", "abstract", "keywords", "university", "college", "department"]);

function words(s: string) { return s.split(/\s+/).map((w) => w.replace(/^[^\w;'",.[{/]+|[.,:)]+$/g, "")).filter(Boolean); }

/** Kruti text has no real Devanagari letters and contains tell-tale encoded words. */
export function looksLikeKruti(text: string): boolean {
  if (!text.trim()) return false;
  const deva = (text.match(/[\u0900-\u097F]/g) ?? []).length;
  if (deva > text.length * 0.1) return false;
  const ws = words(text); if (!ws.length) return false;
  const hits = ws.filter((w) => KRUTI_WORDS.has(w)).length;
  const eng = ws.filter((w) => ENGLISH_WORDS.has(w.toLowerCase())).length;
  if (ws.length <= 12) return hits >= 1 && eng === 0;
  return hits >= Math.max(2, ws.length * 0.03) && hits > eng;
}

function convertLine(line: string): string {
  if (!line.trim() || /@|https?:\/\//.test(line)) return line;
  const ws = words(line);
  if (ws.some((w) => ENGLISH_WORDS.has(w.toLowerCase()))) return line;
  return krutiToUnicode(line);
}

/** Normalize any uploaded/pasted text: Unicode (any language) stays untouched; legacy Kruti lines become Unicode. */
export function normalizeText(text: string): { text: string; converted: boolean } {
  if (!looksLikeKruti(text)) return { text, converted: false };
  return { text: text.split("\n").map(convertLine).join("\n"), converted: true };
}
