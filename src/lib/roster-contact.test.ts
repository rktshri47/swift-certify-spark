import { describe, expect, it } from "vitest";
import { contactKeys, rosterEmail, rosterMobile } from "./roster-contact";

describe("organizer optional contacts", () => {
  it("accepts an omitted mobile", () => { expect(rosterMobile.parse(undefined)).toBe(""); });
  it("accepts an omitted email", () => { expect(rosterEmail.parse(undefined)).toBe(""); });
  it("rejects a supplied invalid mobile", () => { expect(rosterMobile.safeParse("123").success).toBe(false); });
  it("rejects a supplied invalid email", () => { expect(rosterEmail.safeParse("not-an-email").success).toBe(false); });
  it("does not give contact-free people a shared duplicate key", () => { expect(contactKeys({ mobile: "", email: "" })).toEqual([]); });
  it("retains real mobile duplicate matching", () => { expect(contactKeys({ mobile: "+919876543210", email: "" })).toEqual(["mobile:+919876543210"]); });
  it("retains real email duplicate matching", () => { expect(contactKeys({ mobile: "", email: "Sohan@example.com" })).toEqual(["email:sohan@example.com"]); });
});