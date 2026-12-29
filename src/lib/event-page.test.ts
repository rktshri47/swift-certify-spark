import { describe, expect, it } from "vitest";
import { buildEventPage } from "./cergema.functions";

/** The few database calls the page makes: no paper call, and every private picture gets a link. */
const db = {
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
  storage: { from: () => ({ createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://signed/${path}`, error: null })) }) }) },
};
const row = {
  id: "e", title: "Seminar", slug: "seminar", event_type: "in_person", start_date: "2027-01-10T04:30:00Z", end_date: "2027-01-11T11:30:00Z", venue_name: "Hall",
  hero_image_url: null, description_bilingual: {}, rules_and_guidelines: null, co_hosts: [], is_registration_open: true, is_completed: false, organizations: { name: "College" },
  event_page_content: { show_schedule: true, schedule: [{ time: "10:30", title: "Welcome" }], show_speakers: true, speakers: [{ name: "Dr. A", role: "Chair", photo: "asset:speakers/a.png" }] },
  sponsors: [{ name: "Acme", role: "Sponsor", logoUrl: "asset:partners/b.png" }],
};

describe("the event page, for the preview and for visitors", () => {
  it("carries the saved schedule, speaker and sponsor", async () => {
    const page = await buildEventPage(db, row as unknown as Parameters<typeof buildEventPage>[1]);
    expect(page.content.schedule).toEqual([{ time: "10:30", title: "Welcome" }]);
    expect(page.content.speakers?.[0]).toMatchObject({ name: "Dr. A", photoUrl: "https://signed/speakers/a.png" });
    expect(page.sponsors).toEqual([{ name: "Acme", role: "Sponsor", logoUrl: "https://signed/partners/b.png" }]);
  });
});
