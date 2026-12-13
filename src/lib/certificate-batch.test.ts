import { describe, expect, it } from "vitest";
import { certificateBatchSchema, localCertificateToday, readCertificateBatch, isCertificateDate } from "./certificate-batch";

describe("certificate batch dates", () => {
  it("defaults to today's local date", () => expect(localCertificateToday(new Date(2026, 11, 13, 11, 14))).toBe("2026-12-13"));
  it("requires an issue date", () => expect(certificateBatchSchema.safeParse({ purpose: "training", issueDate: "", validUntil: null }).success).toBe(false));
  it("allows no expiry", () => expect(certificateBatchSchema.parse({ purpose: "appreciation", issueDate: "2026-12-13", validUntil: null }).validUntil).toBeNull());
  it("rejects expiry before issue", () => expect(certificateBatchSchema.safeParse({ purpose: "training", issueDate: "2026-12-13", validUntil: "2026-12-12" }).success).toBe(false));
  it("accepts optional future validity", () => expect(certificateBatchSchema.parse({ purpose: "membership", issueDate: "2026-12-13", validUntil: "2028-12-13" }).validUntil).toBe("2028-12-13"));
  it("rejects nonexistent calendar dates", () => expect(isCertificateDate("2026-02-30")).toBe(false));
  it("does not add metadata to legacy certificates", () => expect(readCertificateBatch({})).toBeNull());
});