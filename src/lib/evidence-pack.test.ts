import { describe, expect, it } from "vitest";
import { attendanceTotals, esc, eventPackHtml, periodPackHtml, type PackAttendee } from "./evidence-pack";

const row = (o: Partial<PackAttendee>): PackAttendee => ({ name: "A", certificateId: "CGM-2026-X", role: "participant", checkedIn: false, checkedInAt: null, checkedOutAt: null, certificateIssued: false, ...o });

describe("attendanceTotals", () => {
  it("counts attendance, certificates and hours only for people with both scans", () => {
    const t = attendanceTotals([
      row({ checkedIn: true, checkedInAt: "2026-11-18T05:00:00Z", checkedOutAt: "2026-11-18T08:00:00Z", certificateIssued: true }),
      row({ checkedIn: true, checkedInAt: "2026-11-18T05:00:00Z" }),
      row({}),
    ]);
    expect(t).toEqual({ registered: 3, attended: 2, certificates: 1, totalMinutes: 180, withHours: 1 });
  });
});

describe("eventPackHtml", () => {
  const event = { title: "Teacher <Training>", organizationName: "School", parentOrganizationName: "Trust HQ", startDate: "2026-11-18T05:00:00Z", endDate: null, venue: "Hall" };
  it("escapes names and lists only attendees in the register", () => {
    const html = eventPackHtml(event, [row({ name: "<script>x</script>", checkedIn: true, checkedInAt: "2026-11-18T05:00:00Z" }), row({ name: "Absent Person" })], { verifyBase: "https://x.test" });
    expect(html).toContain("Teacher &lt;Training&gt;");
    expect(html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(html).not.toContain("<script>x");
    expect(html).not.toContain("Absent Person");
    expect(html).toContain("branch of Trust HQ");
  });
});

describe("periodPackHtml", () => {
  const ev = (branchName: string, attended: number) => ({ title: "E", branchName, startDate: "2026-07-01T00:00:00Z", endDate: null, venue: "", registered: 10, attended, certificates: attended, totalMinutes: 60 * attended, withHours: attended });
  it("adds a branch table only when there is more than one branch", () => {
    expect(periodPackHtml({ name: "HQ", verified: true }, { from: "2026-04-01", to: "2027-03-31" }, [ev("HQ", 5), ev("Branch A", 3)])).toContain("By branch");
    expect(periodPackHtml({ name: "HQ", verified: false }, { from: "2026-04-01", to: "2027-03-31" }, [ev("HQ", 5)])).not.toContain("By branch");
  });
});

describe("esc", () => it("escapes quotes and ampersands", () => expect(esc(`a&"b'`)).toBe("a&amp;&quot;b&#39;")));
