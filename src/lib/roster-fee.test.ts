import { describe, expect, it } from "vitest";
import { parsePaymentStatus } from "./roster-fee";

describe("parsePaymentStatus", () => {
  it("paid words", () => { expect(parsePaymentStatus("Paid")).toBe("paid"); expect(parsePaymentStatus("yes")).toBe("paid"); expect(parsePaymentStatus("done")).toBe("paid"); });
  it("pending words", () => { expect(parsePaymentStatus("Pending")).toBe("pending"); expect(parsePaymentStatus("unpaid")).toBe("pending"); expect(parsePaymentStatus("no")).toBe("pending"); });
  it("exempt words", () => { expect(parsePaymentStatus("Exempt")).toBe("exempt"); expect(parsePaymentStatus("free")).toBe("exempt"); expect(parsePaymentStatus("complimentary")).toBe("exempt"); });
  it("blank is no fee info", () => { expect(parsePaymentStatus("")).toBeNull(); });
});
