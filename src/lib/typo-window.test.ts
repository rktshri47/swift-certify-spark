import { describe, expect, it } from "vitest";
import { typoWindowUntil } from "./typo-window";

const end = "2026-10-10T10:00:00.000Z";
const t = (iso: string) => new Date(iso).getTime();

describe("24-hour typo window", () => {
  it("is open 23 hours after the event ends", () => {
    expect(typoWindowUntil(end, { issued: false, locked: false }, t("2026-10-11T09:00:00Z"))).toBe("2026-10-11T10:00:00.000Z");
  });
  it("closes exactly 24 hours after the event ends", () => {
    expect(typoWindowUntil(end, { issued: false, locked: false }, t("2026-10-11T10:00:00Z"))).toBeNull();
  });
  it("closes once the certificate is issued", () => {
    expect(typoWindowUntil(end, { issued: true, locked: false }, t("2026-10-10T12:00:00Z"))).toBeNull();
  });
  it("closes when the organizer locked the record", () => {
    expect(typoWindowUntil(end, { issued: false, locked: true }, t("2026-10-10T12:00:00Z"))).toBeNull();
  });
});
