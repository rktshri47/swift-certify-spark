import { describe, expect, it } from "vitest";
import { emailPerson, passOnWhatsapp, whatsappNumber } from "./person-message";

const person = { name: "A & B Rao", email: "a+b@example.com" };
const read = (link: string) => { const u = new URL(link); return { to: decodeURIComponent(u.pathname), subject: u.searchParams.get("subject"), body: u.searchParams.get("body") }; };

describe("messages to one person", () => {
  it("fills the email with the event, the name and the pass link", () => {
    const m = read(emailPerson(person, "Art & Craft: 50% day?", "https://utsara.com/pass/X-1"));
    expect(m.to).toBe("a+b@example.com");
    expect(m.subject).toBe("Art & Craft: 50% day?");
    expect(m.body).toContain("Hello A & B Rao,\r\n");
    expect(m.body).toContain("https://utsara.com/pass/X-1");
  });
  it("leaves the pass link out for a draft event", () => {
    const m = read(emailPerson(person, "Seminar", null));
    expect(m.body).toContain("Seminar");
    expect(m.body).not.toMatch(/pass|http/);
  });
  it("writes Indian numbers the way WhatsApp needs", () => {
    expect(whatsappNumber("098765 43210")).toBe("919876543210");
    expect(whatsappNumber("+919876543210")).toBe("919876543210");
    expect(passOnWhatsapp({ name: "Asha", mobile: "+919876543210" }, "https://x/pass/1")).toContain("wa.me/919876543210?text=Hello%20Asha");
  });
});
