import { describe, expect, it } from "vitest";
import { printParts } from "./certificate-template";

describe("certificate print options", () => {
  it("prints everything when no option is given (downloads)", () => {
    expect(printParts()).toEqual({ background: true, wording: true, signatureImages: true });
  });
  it("pre-printed paper with pen signatures adds only name, QR and ID", () => {
    expect(printParts({ background: false, signatures: false })).toEqual({ background: false, wording: false, signatureImages: false });
  });
  it("pre-printed paper can still carry printed signatures", () => {
    expect(printParts({ background: false, signatures: true }).signatureImages).toBe(true);
  });
  it("plain paper can leave the signature space empty", () => {
    expect(printParts({ background: true, signatures: false })).toEqual({ background: true, wording: true, signatureImages: false });
  });
});
