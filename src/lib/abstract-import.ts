// Browser-safe rules for papers the organizer brings in (typed in, or from a Google Form / spreadsheet) and for paper invites.

export type PaperRow = {
  line: number; title: string; authorName: string; authorEmail: string; authorMobile: string; authorAffiliation: string;
  track: string; presentationType: "oral" | "poster"; abstractText: string; keywords: string[]; link: string; problems: string[];
};

/** The first web link in a cell (Google Forms writes Drive links there); "" when there is none. */
export function firstLink(raw: string): string {
  const m = raw.match(/https?:\/\/[^\s,;"'<>]+/i)?.[0] ?? "";
  return m.length <= 500 ? m : "";
}

/** +91 is added to plain 10-digit Indian numbers; other numbers are kept. Returns "" when it is not a phone number. */
export function normalizeMobile(raw: string): string {
  let m = raw.replace(/[\s\-().]/g, "");
  if (/^0\d{10}$/.test(m)) m = m.slice(1);
  if (/^91\d{10}$/.test(m)) m = `+${m}`;
  if (/^[6-9]\d{9}$/.test(m)) m = `+91${m}`;
  return /^\+[1-9]\d{7,14}$/.test(m) ? m : "";
}

type Key = "keywords" | "link" | "title" | "email" | "mobile" | "affiliation" | "track" | "type" | "abstract" | "name";
// Order matters: "Abstract title" is a title, "Name of college" is an institution, "Author name" is a name.
const HEADERS: [Key, RegExp][] = [
  ["keywords", /key\s*-?\s*words?|मुख्य\s*शब्द/],
  ["link", /upload|drive|\blink\b|\bfile\b|attach/],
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
    if (hit === "link" && /payment|receipt|fee|photo|screenshot|transaction/.test(h)) return;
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
    // No abstract in the sheet is fine: the paper waits for the author's file.
    if (abstractText.length > 0 && abstractText.length < 30) problems.push("abstract too short");
    const rawTrack = get("track");
    const track = tracks.find((t) => t.toLowerCase() === rawTrack.toLowerCase()) ?? rawTrack;
    return {
      line: i + 2, title: title.slice(0, 300), authorName: authorName.slice(0, 120), authorEmail, authorMobile, authorAffiliation: get("affiliation").slice(0, 200),
      track: track.slice(0, 120), presentationType: /poster/i.test(get("type")) ? "poster" : "oral", abstractText: abstractText.slice(0, 6000), link: firstLink(get("link")),
      keywords: get("keywords").split(/[,;|]/).map((k) => k.trim().slice(0, 60)).filter(Boolean).slice(0, 8), problems,
    };
  });
}

type Incoming = { title: string; authorName: string; authorEmail: string; abstractText: string };
type Existing = { id: string; submission_no: string; author_email: string; title: string; abstract_text: string };

/**
 * Papers the organizer brings in. Only the very same paper (same email and title) is left out, with the reason.
 * A paper that is still waiting for its abstract is completed, not repeated. A shared mobile number never blocks anyone.
 */
export function sortPapers<T extends Incoming>(rows: T[], existing: Existing[]): { fresh: T[]; fill: { id: string; row: T }[]; skipped: { name: string; reason: string }[] } {
  const key = (email: string, title: string) => `${email.toLowerCase()}|${title.trim().toLowerCase()}`;
  const same = new Map(existing.map((e) => [key(e.author_email, e.title), e]));
  const waiting = new Map(existing.filter((e) => !e.abstract_text.trim()).map((e) => [e.author_email.toLowerCase(), e]));
  const batch = new Set<string>();
  const fresh: T[] = []; const fill: { id: string; row: T }[] = []; const skipped: { name: string; reason: string }[] = [];
  for (const r of rows) {
    const k = key(r.authorEmail, r.title); const hit = same.get(k); const hasText = r.abstractText.trim().length > 0;
    if (batch.has(k)) { skipped.push({ name: r.authorName, reason: `${r.authorName}: this paper is twice in the file.` }); continue; }
    batch.add(k);
    const wait = hit && !hit.abstract_text.trim() ? hit : !hit ? waiting.get(r.authorEmail.toLowerCase()) : undefined;
    if (wait && hasText) { fill.push({ id: wait.id, row: r }); waiting.delete(r.authorEmail.toLowerCase()); continue; }
    if (hit) { skipped.push({ name: r.authorName, reason: `${r.authorName}: this paper is already here (${hit.submission_no}).` }); continue; }
    fresh.push(r);
  }
  return { fresh, fill, skipped };
}

export type SheetPaper = { title: string; titleAwaited: boolean; track: string; presentationType: "oral" | "poster"; abstractText: string; link: string };

type PKey = "kind" | "title" | "link" | "track" | "presenting" | "abstract";
// Order matters: "Mode of presentation" is the kind, "Title of the paper" a title, "Upload abstract" a link, "Are you presenting?" the yes/no.
const PAPER_HEADERS: [PKey, RegExp][] = [
  ["kind", /(mode|type|kind)\s*of\s*presentation|presentation\s*(mode|type)|oral\s*(\/|or)\s*poster/],
  ["title", /(paper|abstract|presentation|poster|research).*(title|topic)|(title|topic).*(paper|abstract|presentation|poster|research)|शोध.*शीर्षक|पेपर.*शीर्षक/],
  ["link", /(upload|drive|\blink\b|\bfile\b|attach).*(paper|abstract|manuscript)|(paper|abstract|manuscript).*(upload|drive|\blink\b|\bfile\b|attach)/],
  ["track", /sub\s*-?\s*theme|\btheme\b|\btrack\b/],
  ["presenting", /presenting|present\s+(a\s+|an\s+|your\s+|the\s+)?(paper|poster|research)|(paper|poster)\s*present|पेपर\s*प्रस्तुत|शोध\s*पत्र\s*प्रस्तुत/],
  ["abstract", /abstract|सारांश|शोध\s*सार/],
];

/** Finds the paper columns of a registration sheet. Returns null when the sheet says nothing about papers. */
export function sheetPaperReader(header: string[]): ((row: string[], name: string) => SheetPaper | null) | null {
  const cols: Partial<Record<PKey, number>> = {};
  header.forEach((raw, i) => {
    const h = raw.trim().toLowerCase();
    if (!h || /co\s*-?\s*author|सह\s*-?\s*लेखक/.test(h)) return;
    const hit = PAPER_HEADERS.find(([, re]) => re.test(h))?.[0];
    if (hit && cols[hit] === undefined) cols[hit] = i;
  });
  if (cols.title === undefined && cols.presenting === undefined) return null;
  return (row, name) => {
    const get = (k: PKey) => { const c = cols[k]; return c === undefined ? "" : (row[c] ?? "").trim(); };
    const answer = get("presenting").toLowerCase();
    if (/^(n|no|nil|none|na|n\/a|नहीं|नही|false|0|-)$/.test(answer)) return null;
    const yes = /^(y|yes|हाँ|हां|true|1)(\W|$)/.test(answer) || (/oral|poster|present/.test(answer) && !/\b(no|not|without)\b/.test(answer));
    const title = get("title").replace(/\s+/g, " ").slice(0, 300); const link = firstLink(get("link")); const text = get("abstract");
    const abstractText = text.length >= 30 && !/^https?:\/\/\S+$/i.test(text) ? text.slice(0, 6000) : "";
    const real = title.length >= 5 && !/^(n|no|nil|none|na|n\/a|नहीं)$/i.test(title);
    if (!real && !yes && !link && !abstractText) return null;
    return { title: real ? title : `Title awaited – ${name}`.slice(0, 300), titleAwaited: !real, track: get("track").slice(0, 120),
      presentationType: /poster/i.test(`${get("kind")} ${answer}`) ? "poster" : "oral", abstractText, link: link || firstLink(text) };
  };
}

type Person = { name_english: string | null; email: string | null; certificate_id: string };

/** Paper invites go only to registered people with a real email whose abstract has not arrived yet, once per email. */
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

type RosterPerson = { id: string; email: string | null; mobile_number: string | null; certificate_id: string; payment_status: string | null };

/** Whether a paper's author is in the People list: the linked person first, else the same email, else the same mobile. */
export function registeredAuthor(a: { participantId: string | null; email: string; mobile: string }, people: RosterPerson[]): { registrationId: string | null; paymentStatus: string | null } {
  const email = a.email.toLowerCase();
  const p = people.find((x) => x.id === a.participantId) ?? people.find((x) => (x.email ?? "").toLowerCase() === email) ?? people.find((x) => !!a.mobile && x.mobile_number === a.mobile);
  return { registrationId: p?.certificate_id ?? null, paymentStatus: p?.payment_status ?? null };
}
