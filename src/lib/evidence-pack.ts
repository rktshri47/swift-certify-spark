// Printable evidence packs (NAAC / NBA / board inspection style) built from data CerGeMA already holds.
// Pure: returns self-contained HTML that the browser prints to PDF, so Hindi and other scripts render correctly.
import { attendedMinutes, decimalHours, formatDuration } from "./attendance-status";
import { roleLabel } from "./participant-roles";

export type PackAttendee = {
  name: string; certificateId: string; role: string;
  checkedIn: boolean; checkedInAt: string | null; checkedOutAt: string | null; certificateIssued: boolean;
};

export type PackEvent = {
  title: string; organizationName: string; parentOrganizationName?: string | null | undefined;
  startDate: string; endDate: string | null; venue: string;
};

export type EventTotals = { registered: number; attended: number; certificates: number; totalMinutes: number; withHours: number };

export function attendanceTotals(rows: PackAttendee[]): EventTotals {
  let totalMinutes = 0, withHours = 0;
  for (const r of rows) {
    const m = r.checkedIn ? attendedMinutes(r.checkedInAt, r.checkedOutAt) : null;
    if (m !== null) { totalMinutes += m; withHours += 1; }
  }
  return {
    registered: rows.length,
    attended: rows.filter((r) => r.checkedIn).length,
    certificates: rows.filter((r) => r.certificateIssued).length,
    totalMinutes, withHours,
  };
}

export const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "");
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "—");
const dateRange = (a: string, b: string | null) => (b && date(a) !== date(b) ? `${date(a)} to ${date(b)}` : date(a));
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

const STYLE = `
  *{box-sizing:border-box} body{font-family:"Noto Sans","Noto Sans Devanagari",Arial,sans-serif;color:#17211d;margin:0;font-size:11pt;line-height:1.45}
  .page{max-width:190mm;margin:0 auto;padding:14mm 0} h1{font-size:20pt;margin:0 0 4pt} h2{font-size:13pt;margin:18pt 0 6pt;border-bottom:1.5pt solid #17211d;padding-bottom:3pt}
  .muted{color:#55635c} .kv{display:grid;grid-template-columns:repeat(4,1fr);gap:6pt;margin-top:8pt} .kv div{border:1pt solid #c8d0cc;border-radius:4pt;padding:6pt}
  .kv b{display:block;font-size:15pt} table{width:100%;border-collapse:collapse;font-size:9.5pt} th,td{border:0.75pt solid #c8d0cc;padding:3pt 5pt;text-align:left;vertical-align:top}
  th{background:#eef2f0} td.n{text-align:right;font-variant-numeric:tabular-nums} .sig{display:grid;grid-template-columns:repeat(3,1fr);gap:24pt;margin-top:48pt}
  .sig div{border-top:1pt solid #17211d;padding-top:4pt;font-size:9.5pt;text-align:center} .bar{position:fixed;top:0;left:0;right:0;background:#17211d;color:#fff;padding:8px 16px;font:14px Arial}
  .bar button{margin-left:12px;padding:4px 12px} @media print{.bar{display:none}.page{padding:0}} tr{break-inside:avoid}`;

function shell(title: string, body: string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body>`
    + `<div class="bar">Evidence pack ready. Use “Save as PDF” in the print dialog.<button onclick="window.print()">Print / Save PDF</button></div>`
    + `<div class="page">${body}</div></body></html>`;
}

const signatures = `<div class="sig"><div>Event coordinator</div><div>IQAC coordinator</div><div>Head of institution (seal)</div></div>`;

/** One event: summary, verified attendance register with hours, certificate list. */
export function eventPackHtml(event: PackEvent, rows: PackAttendee[], opts: { verifyBase: string; generatedAt?: Date }) {
  const t = attendanceTotals(rows);
  const roles = new Map<string, number>();
  for (const r of rows) if (r.checkedIn) roles.set(r.role, (roles.get(r.role) ?? 0) + 1);
  const issuer = event.parentOrganizationName ? `${event.organizationName} (branch of ${event.parentOrganizationName})` : event.organizationName;
  const register = rows.filter((r) => r.checkedIn).map((r, i) => {
    const m = attendedMinutes(r.checkedInAt, r.checkedOutAt);
    return `<tr><td class="n">${i + 1}</td><td>${esc(r.name)}</td><td>${esc(roleLabel(r.role))}</td><td>${esc(r.certificateId)}</td><td>${time(r.checkedInAt)}</td><td>${m === null ? "—" : time(r.checkedOutAt)}</td><td class="n">${m === null ? "—" : decimalHours(m)}</td><td>${r.certificateIssued ? "Yes" : "No"}</td></tr>`;
  }).join("");
  const body = `
    <p class="muted">${esc(issuer)}</p><h1>${esc(event.title)}</h1>
    <p>${esc(dateRange(event.startDate, event.endDate))}${event.venue ? ` · ${esc(event.venue)}` : ""}</p>
    <h2>1. Summary</h2>
    <div class="kv"><div>Registered<b>${t.registered}</b></div><div>Attended<b>${t.attended}</b><span class="muted">${pct(t.attended, t.registered)} turnout</span></div>
      <div>Certificates issued<b>${t.certificates}</b></div><div>Verified hours<b>${t.withHours ? decimalHours(t.totalMinutes) : "—"}</b><span class="muted">${t.withHours ? `avg ${formatDuration(Math.round(t.totalMinutes / t.withHours))} · ${t.withHours} people` : "no exit scans"}</span></div></div>
    ${roles.size ? `<p class="muted" style="margin-top:8pt">Attended by role: ${[...roles].map(([k, v]) => `${esc(roleLabel(k))} ${v}`).join(" · ")}</p>` : ""}
    <h2>2. Verified attendance register</h2>
    <p class="muted">Entry and exit times were recorded by scanning each attendee's pass at the gate. Hours are exit minus entry.</p>
    ${register ? `<table><thead><tr><th>#</th><th>Name</th><th>Role</th><th>Registration / certificate ID</th><th>Entry</th><th>Exit</th><th>Hours</th><th>Certificate</th></tr></thead><tbody>${register}</tbody></table>` : `<p>No attendance was recorded.</p>`}
    <h2>3. Certificate verification</h2>
    <p>Every certificate carries a QR code and an integrity fingerprint. Any certificate in this register can be checked at <b>${esc(opts.verifyBase)}/verify/&lt;certificate ID&gt;</b>, which shows the recorded attendance.</p>
    ${signatures}
    <p class="muted" style="margin-top:18pt;font-size:8.5pt">Generated by CerGeMA on ${esc(date((opts.generatedAt ?? new Date()).toISOString()))}.</p>`;
  return shell(`${event.title} — evidence pack`, body);
}

export type PeriodEvent = { title: string; branchName: string; startDate: string; endDate: string | null; venue: string } & EventTotals;

/** A period (e.g. academic year) across the organization and its branches. */
export function periodPackHtml(org: { name: string; verified: boolean }, period: { from: string; to: string }, events: PeriodEvent[], opts: { generatedAt?: Date } = {}) {
  const sum = (k: keyof EventTotals) => events.reduce((s, e) => s + e[k], 0);
  const branches = new Map<string, EventTotals & { events: number }>();
  for (const e of events) {
    const b = branches.get(e.branchName) ?? { events: 0, registered: 0, attended: 0, certificates: 0, totalMinutes: 0, withHours: 0 };
    b.events += 1; b.registered += e.registered; b.attended += e.attended; b.certificates += e.certificates; b.totalMinutes += e.totalMinutes; b.withHours += e.withHours;
    branches.set(e.branchName, b);
  }
  const branchRows = [...branches].sort((a, b) => a[0].localeCompare(b[0])).map(([name, b]) => `<tr><td>${esc(name)}</td><td class="n">${b.events}</td><td class="n">${b.registered}</td><td class="n">${b.attended}</td><td class="n">${pct(b.attended, b.registered)}</td><td class="n">${b.certificates}</td><td class="n">${b.withHours ? decimalHours(b.totalMinutes) : "—"}</td></tr>`).join("");
  const eventRows = [...events].sort((a, b) => a.startDate.localeCompare(b.startDate)).map((e, i) => `<tr><td class="n">${i + 1}</td><td>${esc(date(e.startDate))}</td><td>${esc(e.title)}</td><td>${esc(e.branchName)}</td><td class="n">${e.registered}</td><td class="n">${e.attended}</td><td class="n">${e.certificates}</td><td class="n">${e.withHours ? decimalHours(e.totalMinutes) : "—"}</td></tr>`).join("");
  const body = `
    <p class="muted">${org.verified ? "Verified institution · " : ""}Activity evidence report</p><h1>${esc(org.name)}</h1>
    <p>${esc(date(period.from))} to ${esc(date(period.to))}</p>
    <h2>1. Summary</h2>
    <div class="kv"><div>Events held<b>${events.length}</b></div><div>Participants attended<b>${sum("attended")}</b><span class="muted">of ${sum("registered")} registered</span></div>
      <div>Certificates issued<b>${sum("certificates")}</b></div><div>Verified hours<b>${sum("withHours") ? decimalHours(sum("totalMinutes")) : "—"}</b></div></div>
    ${branches.size > 1 ? `<h2>2. By branch</h2><table><thead><tr><th>Branch</th><th>Events</th><th>Registered</th><th>Attended</th><th>Turnout</th><th>Certificates</th><th>Hours</th></tr></thead><tbody>${branchRows}</tbody></table>` : ""}
    <h2>${branches.size > 1 ? 3 : 2}. List of activities</h2>
    ${eventRows ? `<table><thead><tr><th>#</th><th>Date</th><th>Activity</th><th>Organised by</th><th>Registered</th><th>Attended</th><th>Certificates</th><th>Hours</th></tr></thead><tbody>${eventRows}</tbody></table>` : `<p>No events in this period.</p>`}
    <p class="muted" style="margin-top:8pt">Each activity's full attendance register is available as its own evidence pack from the event hub.</p>
    ${signatures}
    <p class="muted" style="margin-top:18pt;font-size:8.5pt">Generated by CerGeMA on ${esc(date((opts.generatedAt ?? new Date()).toISOString()))}.</p>`;
  return shell(`${org.name} — activity report`, body);
}

/** Opens the pack in a new tab; the page has its own Print / Save PDF button. */
export function openPack(html: string) {
  const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
  // No "noopener": with it window.open returns null and we could not tell a blocked pop-up apart.
  const w = window.open(url, "_blank");
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  return Boolean(w);
}
