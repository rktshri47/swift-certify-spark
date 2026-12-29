import { isCertificateDate } from "./certificate-batch";

// A certificate batch ("Certificates only") is an event with no public page and no sign-up:
// the organizer adds names, designs and prints. A full event may be published and opened.
export type Visibility = { isPublished: boolean; isRegistrationOpen: boolean };

/** What is saved for the public switches; a certificate batch always stays private. */
export function visibilityFor(certificateOnly: boolean, wanted: Visibility & { isCompleted: boolean }): Visibility {
  if (certificateOnly) return { isPublished: false, isRegistrationOpen: false };
  return { isPublished: wanted.isPublished, isRegistrationOpen: wanted.isRegistrationOpen && !wanted.isCompleted };
}

/** The two things asked for a batch: a name and a certificate date (YYYY-MM-DD). Returns a message or null. */
export function batchProblem(title: string, date: string): string | null {
  if (title.trim().length < 3) return "Please write a certificate title of at least 3 letters.";
  if (!isCertificateDate(date)) return "Please choose a valid issue date.";
  return null;
}

/** A batch lasts the one chosen day (Indian time), so existing date rules keep working. */
export function batchDates(date: string) { return { startDate: `${date}T10:00`, endDate: `${date}T17:00` }; }

/** A certificate batch's hub has only these sections: names, the certificate, and its few settings. */
export const BATCH_HUB_TABS: readonly string[] = ["participants", "certificates", "settings"];
export function hubTabAllowed(certificateOnly: boolean, tab: string): boolean { return !certificateOnly || BATCH_HUB_TABS.includes(tab); }
/** The section a hub opens on: a batch starts at its names, a full event at its overview. */
export function hubHomeTab(certificateOnly: boolean): "participants" | "overview" { return certificateOnly ? "participants" : "overview"; }
