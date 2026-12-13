/** Rules that protect a certificate once it has been issued, so a slot can't be reused for someone else. */
const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

type PersonalDetails = { guardianName?: string | null | undefined; organization?: string | null | undefined; designation?: string | null | undefined };
/** Newly printed personal values cannot silently change an issued copy. Omitted guardian input preserves it. */
export function issuedPersonalChanged(issued: boolean, before: PersonalDetails, after: PersonalDetails): boolean {
  if (!issued) return false;
  const clean = (value: string | null | undefined) => value?.trim() || "";
  return (after.guardianName !== undefined && clean(before.guardianName) !== clean(after.guardianName)) ||
    clean(before.organization) !== clean(after.organization) || clean(before.designation) !== clean(after.designation);
}

function distance(a: string, b: string) {
  const A = [...a], B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (A[i - 1] === B[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[B.length]!;
}

/** True when the new name is only a spelling fix of the old one (a few letters), not a different person. */
export function isMinorNameFix(oldName: string, newName: string): boolean {
  const a = norm(oldName), b = norm(newName);
  if (a === b) return true;
  if (!a || !b) return false;
  // Adding a middle/last name to the same name is allowed (e.g. "Ramesh" -> "Ramesh Kumar").
  if (b.startsWith(a) || a.startsWith(b)) return Math.abs(a.length - b.length) <= 12;
  return distance(a, b) <= Math.max(2, Math.floor(Math.max(a.length, b.length) * 0.25));
}

/** Same phone number written with or without the India (+91) prefix; other country codes must match exactly. */
export function samePhone(a: string, b: string): boolean {
  const d = (x: string) => x.replace(/[^\d+]/g, "");
  const x = d(a), y = d(b);
  if (x === y) return true;
  const local = (v: string) => (/^\+91\d{10}$/.test(v) ? v.slice(3) : /^0?\d{10}$/.test(v) ? v.slice(-10) : null);
  const lx = local(x), ly = local(y);
  return lx !== null && lx === ly;
}

/** What may change on an attendee whose certificate is already issued. */
export function issuedEditProblem(issued: boolean, before: { name: string; mobile: string; email: string }, after: { name: string; mobile: string; email: string }): string | null {
  if (!issued) return null;
  if (!samePhone(before.mobile, after.mobile) || before.email.toLowerCase() !== after.email.toLowerCase()) return "This person already has a certificate, so the mobile number and email cannot be changed.";
  if (!isMinorNameFix(before.name, after.name)) return "This person already has a certificate. You can only fix small spelling mistakes in the name, not put in a different person's name.";
  return null;
}
