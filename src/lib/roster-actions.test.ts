import { describe, expect, it } from "vitest";
import { rosterActions, type RosterActionPerson } from "./roster-actions";

const eligible: RosterActionPerson = { checkedIn: true, certificateEnabled: true, certificateDownloaded: false, readyNotified: false, paymentStatus: "paid", feeDue: 250 };
describe("roster communication actions", () => {
  it("offers first email and WhatsApp to eligible people", () => {
    expect(rosterActions(eligible, true)).toEqual({ certificateLink: true, whatsappCertificateLink: true, sendEmail: true, shareCertificate: true, payLink: false, more: false });
  });
  it("keeps resend in the menu once notified", () => {
    expect(rosterActions({ ...eligible, readyNotified: true }, true)).toMatchObject({ sendEmail: false, shareCertificate: true, more: true });
  });
  it("keeps communication only in the menu after download", () => {
    expect(rosterActions({ ...eligible, certificateDownloaded: true }, true)).toMatchObject({ sendEmail: false, shareCertificate: false, more: true });
  });
  it("offers payment rather than a ready certificate for unpaid people", () => {
    expect(rosterActions({ ...eligible, paymentStatus: "pending" }, true)).toEqual({ certificateLink: false, whatsappCertificateLink: false, sendEmail: false, shareCertificate: false, payLink: true, more: false });
  });
  it("does not request payment from complimentary people", () => {
    expect(rosterActions({ ...eligible, paymentStatus: "exempt" }, true)).toMatchObject({ certificateLink: true, payLink: false });
  });
  it.each([
    { ...eligible, checkedIn: false },
    { ...eligible, certificateEnabled: false },
  ])("does not offer certificate communication without attendance or enabled certificate", p => {
    expect(rosterActions(p, true)).toMatchObject({ certificateLink: false, whatsappCertificateLink: false, sendEmail: false, shareCertificate: false, more: false });
  });
  it("does not claim certificates ready before completion", () => {
    expect(rosterActions(eligible, false)).toMatchObject({ certificateLink: false, sendEmail: false, shareCertificate: false });
  });
  it("allows WhatsApp certificate sharing after attendance and payment before completion", () => {
    expect(rosterActions(eligible, false).whatsappCertificateLink).toBe(true);
  });
  it("allows WhatsApp certificate sharing for complimentary attendees", () => {
    expect(rosterActions({ ...eligible, paymentStatus: "exempt" }, false).whatsappCertificateLink).toBe(true);
  });
  it("blocks WhatsApp certificate sharing for pending fees before completion", () => {
    expect(rosterActions({ ...eligible, paymentStatus: "pending" }, false).whatsappCertificateLink).toBe(false);
  });
  it("does not offer a zero-due pay link", () => {
    expect(rosterActions({ ...eligible, paymentStatus: "pending", feeDue: 0 }, true).payLink).toBe(false);
  });
});