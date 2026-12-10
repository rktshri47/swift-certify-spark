import { z } from "zod";

// Empty contacts are real omissions, never fabricated contact details.
export const rosterMobile = z.union([z.literal(""), z.string().regex(/^\+[1-9]\d{7,14}$/)]).default("");
export const rosterEmail = z.string().trim().toLowerCase().max(200).refine((value) => !value || z.string().email().safeParse(value).success, "Please enter a valid email.").default("");

export function contactKeys(person: { mobile: string; email: string }) {
  return [person.mobile ? `mobile:${person.mobile}` : "", person.email ? `email:${person.email.toLowerCase()}` : ""].filter(Boolean);
}