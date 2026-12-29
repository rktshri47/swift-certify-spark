type Person = { id: string; name: string; certificateId: string; checkedIn: boolean; certificateEnabled: boolean; certificateIssued: boolean; paymentStatus: string };
export type Skipped = { name: string; certificateId: string; reason: string };

/** People asked for in one server call. Small, so progress moves and Cancel answers soon (the server allows 100). */
export const ZIP_BATCH = 20;
/** Certificates in one ZIP file. More than this and a phone or small laptop can run out of memory. */
export const ZIP_PART = 100;

/** Who goes into the download, how many of them are issued only now, and who is left out and why. */
export function planDownload(people: Person[]): { ready: Person[]; toIssue: number; skipped: Skipped[] } {
  const ready: Person[] = [], skipped: Skipped[] = [];
  for (const p of people) {
    const reason = !p.certificateEnabled ? "Certificate is turned off for this person" : p.paymentStatus === "pending" ? "Fee is pending"
      // Someone who did not come must not use up a certificate; one already issued stays available.
      : !p.checkedIn && !p.certificateIssued ? "Not marked as attended" : null;
    if (reason) skipped.push({ name: p.name, certificateId: p.certificateId, reason }); else ready.push(p);
  }
  return { ready, toIssue: ready.filter((p) => !p.certificateIssued).length, skipped };
}

/** The ID keeps two people with the same name apart. Letters of every language stay; signs a computer refuses in a file name go. */
export function certificateFileName(name: string, certificateId: string): string {
  const clean = name.normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 80).trim();
  return `${clean ? `${clean} - ` : ""}${certificateId}.pdf`;
}

export function inGroups<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));
}
