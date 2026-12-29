import { describe, expect, it } from "vitest";
import { certificateFileName, inGroups, planDownload, ZIP_BATCH, ZIP_PART } from "./certificate-zip";

const p = (o: object) => ({ id: "1", name: "Asha", certificateId: "CGM-1", checkedIn: true, certificateEnabled: true, certificateIssued: false, paymentStatus: "paid", ...o });

describe("download all certificates", () => {
  it("counts only the certificates that will be issued now", () => {
    const r = planDownload([p({}), p({ certificateIssued: true })]);
    expect(r.ready).toHaveLength(2); expect(r.toIssue).toBe(1); expect(r.skipped).toEqual([]);
  });
  it("lists everyone left out with the reason", () => {
    const r = planDownload([p({ certificateEnabled: false }), p({ paymentStatus: "pending" }), p({ checkedIn: false })]);
    expect(r.ready).toEqual([]);
    expect(r.skipped.map((s) => s.reason)).toEqual(["Certificate is turned off for this person", "Fee is pending", "Not marked as attended"]);
  });
  it("keeps a certificate that was issued before, even without attendance", () => {
    expect(planDownload([p({ checkedIn: false, certificateIssued: true })]).toIssue).toBe(0);
    expect(planDownload([p({ checkedIn: false, certificateIssued: true })]).ready).toHaveLength(1);
  });
  it("gives two people with one name different files, safe on any computer", () => {
    expect(certificateFileName("Asha Rao", "CGM-1")).not.toBe(certificateFileName("Asha Rao", "CGM-2"));
    expect(certificateFileName("../A/B: \"C\"", "CGM-1")).toBe("A B C - CGM-1.pdf");
    expect(certificateFileName("आरव शर्मा", "CGM-1")).toBe("आरव शर्मा - CGM-1.pdf");
    expect(certificateFileName(" ", "CGM-1")).toBe("CGM-1.pdf");
  });
  it("works in groups that fit one server call and one file", () => {
    expect(inGroups([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(ZIP_BATCH).toBeLessThanOrEqual(100); expect(ZIP_PART % ZIP_BATCH).toBe(0);
  });
});
