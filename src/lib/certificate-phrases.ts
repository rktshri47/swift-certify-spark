/** Ready-made certificate sentences per language. Text the organizer types is never translated. */
export type PhraseSet = {
  heading: string;
  inAssociation: (names: string) => string;
  body: (event: string | null) => string;
  heldOn: (date: string) => string;
  at: (venue: string) => string;
  dateRange: (a: string, b: string) => string;
  /** `w` = the other authors of the paper, already joined ("A and B"). */
  role: (role: string | null | undefined, d: string | undefined, event: string, w?: string) => string | null;
  and: string; others: string;
};

const en: PhraseSet = {
  heading: "Certificate of Participation",
  inAssociation: (n) => `In association with ${n}`,
  body: (e) => (e ? `for participating in ${e}` : "for participating in this event"),
  heldOn: (d) => `held on ${d}`,
  at: (v) => `at ${v}`,
  dateRange: (a, b) => `${a} to ${b}`,
  and: "and", others: "others",
  role: (role, d, event, w) => {
    switch (role) {
      case "presenter": return d ? (w ? `for presenting the paper titled "${d}", co-authored with ${w}, in ${event}` : `for presenting the paper titled "${d}" in ${event}`) : `for presenting a paper in ${event}`;
      case "co_author": return d ? `for co-authoring the paper titled "${d}"${w ? ` with ${w}` : ""}, presented in ${event}` : `for co-authoring a paper presented in ${event}`;
      case "winner": return d ? `for securing ${d} in ${event}` : `for winning a prize in ${event}`;
      case "speaker": return d ? `in grateful recognition of the talk on "${d}" at ${event}` : `in grateful recognition of speaking at ${event}`;
      case "chief_guest": return `in grateful recognition of gracing ${event} as ${d || "Chief Guest"}`;
      case "judge": return d ? `for serving as a judge for ${d} in ${event}` : `for serving as a judge in ${event}`;
      case "session_chair": return d ? `for chairing the session "${d}" in ${event}` : `for chairing a session in ${event}`;
      case "organizer": return d ? `for valuable contribution as ${d} in organizing ${event}` : `for valuable contribution in organizing ${event}`;
      case "volunteer": return `for dedicated service as a volunteer in ${event}`;
      default: return null;
    }
  },
};

const hi: PhraseSet = {
  heading: "सहभागिता प्रमाण-पत्र",
  inAssociation: (n) => `${n} के सहयोग से`,
  body: (e) => (e ? `को ${e} में सक्रिय सहभागिता हेतु यह प्रमाण-पत्र प्रदान किया जाता है` : "को इस कार्यक्रम में सक्रिय सहभागिता हेतु यह प्रमाण-पत्र प्रदान किया जाता है"),
  heldOn: (d) => `दिनांक ${d}`,
  at: (v) => `स्थान: ${v}`,
  dateRange: (a, b) => `${a} से ${b} तक`,
  and: "एवं", others: "अन्य",
  role: (role, d, event, w) => {
    switch (role) {
      case "presenter": return d ? (w ? `को ${event} में ${w} के साथ सह-लिखित "${d}" शीर्षक शोध-पत्र प्रस्तुत करने हेतु` : `को ${event} में "${d}" शीर्षक शोध-पत्र प्रस्तुत करने हेतु`) : `को ${event} में शोध-पत्र प्रस्तुत करने हेतु`;
      case "co_author": return d ? `को ${event} में प्रस्तुत "${d}" शीर्षक शोध-पत्र के ${w ? `${w} के साथ ` : ""}सह-लेखन हेतु` : `को ${event} में प्रस्तुत शोध-पत्र के सह-लेखन हेतु`;
      case "winner": return d ? `को ${event} में ${d} प्राप्त करने हेतु` : `को ${event} में पुरस्कार प्राप्त करने हेतु`;
      case "speaker": return d ? `को ${event} में "${d}" विषय पर व्याख्यान हेतु सादर आभार सहित` : `को ${event} में वक्ता के रूप में व्याख्यान हेतु सादर आभार सहित`;
      case "chief_guest": return `को ${event} में ${d || "मुख्य अतिथि"} के रूप में गरिमामयी उपस्थिति हेतु सादर आभार सहित`;
      case "judge": return d ? `को ${event} में ${d} के निर्णायक के रूप में सेवा हेतु` : `को ${event} में निर्णायक के रूप में सेवा हेतु`;
      case "session_chair": return d ? `को ${event} में "${d}" सत्र की अध्यक्षता हेतु` : `को ${event} में सत्र की अध्यक्षता हेतु`;
      case "organizer": return d ? `को ${event} के आयोजन में ${d} के रूप में बहुमूल्य योगदान हेतु` : `को ${event} के आयोजन में बहुमूल्य योगदान हेतु`;
      case "volunteer": return `को ${event} में स्वयंसेवक के रूप में समर्पित सेवा हेतु`;
      default: return null;
    }
  },
};

const SETS: Record<string, PhraseSet> = { en, hi };
/** Languages that have ready-made sentences today (others fall back to English). */
export const PHRASE_LANGUAGES = Object.keys(SETS);
export const phrasesFor = (lang: string | null | undefined): PhraseSet => SETS[lang ?? "en"] ?? en;
export const hasPhrases = (lang: string | null | undefined) => Boolean(lang && SETS[lang]);

/** "en" = English only, "<code>" = that language, "<code>+en" = bilingual (that language first). */
export function splitCertLanguage(v: string | null | undefined): string[] {
  if (!v) return ["en"];
  return v.split("+").filter(Boolean);
}

export function formatCertDate(d: Date, lang: string): string {
  const locale = lang === "en" ? "en-IN" : `${lang}-IN`;
  return d.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
}
