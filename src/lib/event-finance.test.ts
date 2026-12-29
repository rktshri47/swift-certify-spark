import { describe, expect, it } from "vitest";
import { billType, canManageMoney, creditUse, expenseCsv, financeCsv, financeSummary, rupeesPerCredit, type MoneyEntry } from "./event-finance";

const entry = (p: Partial<MoneyEntry>): MoneyEntry => ({ id: "1", kind: "expense", category: "food", title: "Lunch", amount: 100, date: "2027-01-10", party: "", handledBy: "", mode: "upi", hasBill: false, ...p });

describe("event money", () => {
  it("adds fees and other income, takes away bills and payment charges", () => {
    const s = financeSummary({ feesOnline: 10000, feesOffline: 2500.5, paymentCharges: 236, entries: [
      entry({ kind: "income", category: "sponsorship", amount: 5000 }), entry({ amount: 3000.25, hasBill: true }), entry({ category: "venue", amount: 4000 }), entry({ amount: 0.1 }), entry({ amount: 0.2 }),
    ] });
    expect(s).toMatchObject({ fees: 12500.5, otherIncome: 5000, moneyIn: 17500.5, spent: 7000.55, moneyOut: 7236.55, balance: 10263.95, withoutBill: 3 });
    expect(s.expenseByCategory.map((c) => [c.key, c.count, c.amount])).toEqual([["venue", 1, 4000], ["food", 3, 3000.55]]);
  });
  it("shows a loss as a negative balance and files unknown categories under Other", () => {
    const s = financeSummary({ feesOnline: 0, feesOffline: 0, paymentCharges: 0, entries: [entry({ category: "gone", amount: 50 })] });
    expect(s.balance).toBe(-50); expect(s.expenseByCategory[0]?.label).toBe("Other");
  });
  it("keeps volunteers and other organizations out", () => {
    const r = (role: string, organization_id: string | null) => [{ role, organization_id }];
    expect(canManageMoney(r("org_admin", "a"), "a")).toBe(true); expect(canManageMoney(r("event_manager", "a"), "a")).toBe(true);
    expect(canManageMoney(r("platform_admin", null), "a")).toBe(true);
    expect(canManageMoney(r("volunteer", "a"), "a")).toBe(false); expect(canManageMoney(r("org_admin", "b"), "a")).toBe(false);
  });
});

describe("credits", () => {
  it("groups what credits were spent on and ignores credits added", () => {
    const u = creditUse([{ credits: -1, description: "Certificate A", reference: "cert:1" }, { credits: -1, description: "Certificate B", reference: "cert:2" },
      { credits: -5, description: "AI writing assistant: description", reference: null }, { credits: -3, description: "AI writing assistant: rules", reference: null }, { credits: 100, description: "Welcome AI credits", reference: null }]);
    expect(u).toEqual({ credits: 10, lines: [{ label: "AI writing", count: 2, credits: 8 }, { label: "Certificates beyond the free ones", count: 2, credits: 2 }] });
  });
  it("prices a credit from real recharges only", () => {
    expect(rupeesPerCredit([{ credits: 100, amountInr: 100 }, { credits: 300, amountInr: 200 }, { credits: 50, amountInr: 0 }])).toBe(0.75);
    expect(rupeesPerCredit([{ credits: 50, amountInr: 0 }])).toBeNull();
  });
});

describe("files", () => {
  it("accepts pictures and PDFs by content, not by name", () => {
    const b = (s: string) => new TextEncoder().encode(s);
    expect(billType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg"); expect(billType(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe("image/png");
    expect(billType(b("RIFF0000WEBP"))).toBe("image/webp"); expect(billType(b("%PDF-1.7"))).toBe("application/pdf");
    expect(billType(b("<svg onload=x>"))).toBeNull(); expect(billType(new Uint8Array())).toBeNull();
  });
  it("exports only the expenses, oldest first, with their total", () => {
    const csv = expenseCsv("Fest", [entry({ title: "Banners", amount: 50.25, date: "2027-01-12" }), entry({ title: "+91 cab", amount: 100, date: "2027-01-10" }), entry({ kind: "income", category: "grant", title: "Grant", amount: 900 })]);
    expect(csv.split("\n").slice(3)).toEqual(["2027-01-10,Food and refreshments,'+91 cab,,,UPI,No,100", "2027-01-12,Food and refreshments,Banners,,,UPI,No,50.25", "Total,,,,,,,150.25"]);
  });
  it("never lets typed text run as a formula in Excel", () => {
    const list = [entry({ title: '=HYPERLINK("x")', party: "A, B" })];
    const csv = financeCsv("Fest", financeSummary({ feesOnline: 0, feesOffline: 0, paymentCharges: 0, entries: list }), list);
    expect(csv).toContain(`"'=HYPERLINK(""x"")","A, B"`); expect(csv).toContain("Balance (INR),-100");
  });
});
