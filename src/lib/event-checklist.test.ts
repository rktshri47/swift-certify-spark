import { describe, expect, it } from "vitest";
import { checklist, detailsReady } from "./event-checklist";

const none = { details: false, program: false, design: false, names: false, webRegistration: false, gateStaff: false };
const all = { details: true, program: true, design: true, names: true, webRegistration: true, gateStaff: true };
const event = { certificateOnly: false, published: false, over: false, virtual: false, canInvite: true };
const ids = (...a: Parameters<typeof checklist>) => checklist(...a).map((s) => s.id);

describe("what next for an event", () => {
  it("lists every step of a new event in order", () => expect(ids(none, event)).toEqual(["details", "program", "design", "publish", "share", "staff"]));
  it("shows only what is left, and nothing when all is done", () => {
    expect(ids({ ...all, design: false }, { ...event, published: true })).toEqual(["design"]);
    expect(ids(all, { ...event, published: true })).toEqual([]);
  });
  it("is shorter for certificate-only batches", () => {
    expect(ids(none, { ...event, certificateOnly: true })).toEqual(["names", "design"]);
    expect(ids({ ...none, names: true, design: true }, { ...event, certificateOnly: true })).toEqual([]);
  });
  it("leaves out gate staff when the event is online or the plan has no team", () => {
    expect(ids(none, { ...event, virtual: true })).not.toContain("staff");
    expect(ids(none, { ...event, canInvite: false })).not.toContain("staff");
  });
  it("asks for nothing once the event is over", () => expect(ids(none, { ...event, over: true })).toEqual([]));
  it("wants a description and a place, or a joining link online", () => {
    expect(detailsReady({ descriptions: { en: "Hi" }, venue: "Hall", meetingUrl: null, virtual: false })).toBe(true);
    expect(detailsReady({ descriptions: { en: " " }, venue: "Hall", meetingUrl: null, virtual: false })).toBe(false);
    expect(detailsReady({ descriptions: { en: "Hi" }, venue: "Hall", meetingUrl: null, virtual: true })).toBe(false);
    expect(detailsReady({ descriptions: null, venue: null, meetingUrl: "https://x", virtual: true })).toBe(false);
  });
});
