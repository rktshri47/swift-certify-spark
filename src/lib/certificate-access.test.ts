import { describe, expect, it } from "vitest";
import { hasIssuedCertificate, holderCanSeeCertificate } from "./certificate-access";

const issuedAt = "2026-12-09T07:00:00.000Z";
const hash = "stored-server-issued-fingerprint";

describe("certificate access independent of event publication", () => {
  it("recognizes an issued credential without requiring event publication", () => {
    expect(hasIssuedCertificate(issuedAt, hash)).toBe(true);
  });
  it("requires the stored issuance date", () => {
    expect(hasIssuedCertificate(null, hash)).toBe(false);
  });
  it("requires the stored integrity fingerprint", () => {
    expect(hasIssuedCertificate(issuedAt, null)).toBe(false);
  });
  it("allows the verified holder to access an already-issued private certificate", () => {
    expect(holderCanSeeCertificate(false, issuedAt, hash)).toBe(true);
  });
  it("does not expose an unissued private registration to the holder download flow", () => {
    expect(holderCanSeeCertificate(false, null, null)).toBe(false);
  });
  it("preserves published registration visibility before issuance", () => {
    expect(holderCanSeeCertificate(true, null, null)).toBe(true);
  });
});