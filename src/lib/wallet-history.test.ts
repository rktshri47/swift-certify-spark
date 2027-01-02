import { describe, expect, it } from "vitest";
import { walletAmount, walletKind } from "./wallet-history";

describe("wallet history", () => {
  it("counts incoming credits as added and outgoing credits as used", () => {
    expect(walletKind(500)).toBe("added");
    expect(walletKind(-10)).toBe("used");
    expect(walletAmount(500, 50000)).toBe("+500 credits");
    expect(walletAmount(-10, null)).toBe("−10 credits");
  });
  it("shows the money paid for a plan instead of zero credits", () => {
    expect(walletKind(0)).toBe("plans");
    expect(walletAmount(0, 999900)).toBe("₹9,999");
  });
});
