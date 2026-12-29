import { describe, expect, it } from "vitest";
import { gateDecision } from "./gate-rules";

const guest = { checkinStatus: false, feeDue: 0, complimentary: false };

describe("gate check-in", () => {
  it("lets a normal camera scan in at once", () => expect(gateDecision(guest, "camera")).toBe("ok"));
  it("shows the person first when the ID was typed", () => expect(gateDecision(guest, "typed")).toBe("confirm"));
  it("asks for a complimentary guest after a scan too", () => {
    expect(gateDecision({ ...guest, complimentary: true }, "camera")).toBe("confirm");
    expect(gateDecision({ ...guest, complimentary: true }, "typed")).toBe("confirm");
  });
  it("checks in after staff confirm", () => expect(gateDecision({ ...guest, complimentary: true }, "confirmed")).toBe("ok"));
  it("never lets a confirmation skip an unpaid fee or an earlier check-in", () => {
    expect(gateDecision({ ...guest, feeDue: 500 }, "confirmed")).toBe("fee_due");
    expect(gateDecision({ ...guest, checkinStatus: true }, "confirmed")).toBe("duplicate");
  });
});
