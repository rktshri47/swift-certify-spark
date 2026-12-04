// Browser-safe rules for papers the organizer brings in (typed in, or from a Google Form / spreadsheet) and for paper invites.

export type PaperRow = {
  line: number; title: string; authorName: string; authorEmail: string; authorMobile: string; authorAffiliation: string;
  track: string; presentationType: "oral" | "poster"; abstractText: string; keywords: string[]; problems: string[];
};

/** +91 is added to plain 10-digit Indian numbers; other numbers are kept. Returns "" when it is not a phone number. */
export function normalizeMobile(raw: string): string {
  let m = raw.replace(/[\s\-().]/g, "");
  if (/^0\d{10}$/.test(m)) m = m.slice(1);
  if (/^91\d{10}$/.test(m)) m = `+${m}`;
  if (/^[6-9]\d{9}$/.test(m)) m = `+91${m}`;
  return /^\+[1-9]\d{7,14}$/.test(m) ? m : "";
}

type Key = "keywords" | "title" | "email" | "mobile" | "affiliation" | "track" | "type" | "abstract" | "name";
// Order matters: "Abstract title" is a title, "Name of college" is an institution, "Author name" is a name.
const HEADERS: [Key, RegExp][] = [
  ["keywords", /key\s*-?\s*words?|मुख्य\s*शब्द/],
  ["title", /title|topic|शीर्षक/],
  ["email", /e-?mail|ईमेल/],
  ["mobile", /mobile|phone|whats\s*app|contact|मोबाइल/],
  ["affiliation", /institut|affiliation|college|universit|organi[sz]ation|school|department|संस्था/],
  ["track", /theme|track|विषय/],
  ["type", /presentation|oral|poster|mode|type/],
  ["abstract", /abstract|summary|सारांश|शोध\s*सार/],
  ["name", /name|author|नाम/],
];

/** Finds which column holds what, from the title row of a spreadsheet (Google Form titles are understood). */
export function paperColumns(header: string[]): Partial<Record<Key, number>> {
  const cols: Partial<Record<Key, number>> = {};
  header.forEach((raw, i) => {
    const h = raw.trim().toLowerCase();
    if (!h || /co\s*-?\s*author|सह\s*-?\s*लेखक/.test(h)) return;
    const hit = HEADERS.find(([, re]) => re.test(h))?.[0];
    if (hit && cols[hit] === undefined) cols[hit] = i;
  });
  return cols;
}

/** Checks every spreadsheet row; rows with problems are shown to the organizer and left out. */
export function lintPapers(cells: string[][], tracks: string[]): PaperRow[] {
  const cols = paperColumns(cells[0] ?? []);
  const seen = new Set<string>();
  return cells.slice(1).map((r, i) => {
    const get = (k: Key) => { const c = cols[k]; return c === undefined ? "" : (r[c] ?? "").trim(); };
    const problems: string[] = [];
    const title = get("title").replace(/\s+/g, " ");
    const authorName = get("name").replace(/\s+/g, " ");
    const authorEmail = get("email").toLowerCase().replace(/\s/g, "");
    const authorMobile = normalizeMobile(get("mobile"));
    const abstractText = get("abstract");
    if (title.length < 5) problems.push("title missing");
    if (authorName.length < 2) problems.push("author name missing");
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(authorEmail)) problems.push("email invalid");
    else if (seen.has(authorEmail)) problems.push("same email twice in file"); else seen.add(authorEmail);
    if (!authorMobile) problems.push("mobile invalid");
    if (abstractText.length < 30) problems.push("abstract missing");
    const rawTrack = get("track");
    const track = tracks.find((t) => t.toLowerCase() === rawTrack.toLowerCase()) ?? rawTrack;
    return {
      line: i + 2, title: title.slice(0, 300), authorName: authorName.slice(0, 120), authorEmail, authorMobile, authorAffiliation: get("affiliation").slice(0, 200),
      track: track.slice(0, 120), presentationType: /poster/i.test(get("type")) ? "poster" : "oral", abstractText: abstractText.slice(0, 6000),
      keywords: get("keywords").split(/[,;|]/).map((k) => k.trim().slice(0, 60)).filter(Boolean).slice(0, 8), problems,
    };
  });
}

type Incoming = { title: string; authorName: string; authorEmail: string; authorMobile: string };
type Existing = { author_email: string; author_mobile: string; title: string };

/** One person, one paper per event: anyone who already has a paper (same email, mobile or title) is skipped, never overwritten. */
export function freshPapers<T extends Incoming>(rows: T[], existing: Existing[]): { fresh: T[]; skippedNames: string[] } {
  const emails = new Set(existing.map((e) => e.author_email.toLowerCase()));
  const mobiles = new Set(existing.map((e) => e.author_mobile));
  const titles = new Set(existing.map((e) => e.title.trim().toLowerCase()));
  const fresh: T[] = []; const skippedNames: string[] = [];
  for (const r of rows) {
    const email = r.authorEmail.toLowerCase(); const title = r.title.trim().toLowerCase();
    if (emails.has(email) || mobiles.has(r.authorMobile) || titles.has(title)) { skippedNames.push(r.authorName); continue; }
    emails.add(email); mobiles.add(r.authorMobile); titles.add(title); fresh.push(r);
  }
  return { fresh, skippedNames };
}

type Person = { name_english: string | null; email: string | null; certificate_id: string };

/** Paper invites go only to registered people with a real email who have not sent a paper yet, once per email. */
export function paperInviteList(people: Person[], paperEmails: string[]): { name: string; email: string; registrationId: string }[] {
  const done = new Set(paperEmails.map((e) => e.toLowerCase()));
  const out: { name: string; email: string; registrationId: string }[] = [];
  for (const p of people) {
    const email = (p.email ?? "").trim().toLowerCase();
    if (!email || email.endsWith("@spot.cergema.local") || done.has(email)) continue;
    done.add(email); out.push({ name: p.name_english ?? "", email, registrationId: p.certificate_id });
  }
  return out;
}
