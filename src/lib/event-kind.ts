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
  if (title.trim().length < 3) return "Please write a name of at least 3 letters.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T12:00:00`).getTime())) return "Please choose the date.";
  return null;
}

/** A batch lasts the one chosen day (local time), so existing date rules keep working. */
export function batchDates(date: string) { return { startDate: `${date}T10:00`, endDate: `${date}T17:00` }; }
