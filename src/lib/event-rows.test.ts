import { describe, expect, it } from "vitest";
import { firstGap, readEventPartners } from "./event-rows";

const full = { schedule: [{ time: "10:30", title: "Welcome" }], speakers: [{ name: "A", role: "Chair" }], partners: [{ name: "B", role: "Sponsor", logoUrl: null }] };

describe("half-filled rows", () => {
  it("accepts complete rows and rows with nothing in them", () => {
    expect(firstGap(full)).toBeNull();
    expect(firstGap({ schedule: [{ time: " ", title: "" }], speakers: [{ name: "", role: "" }], partners: [{ name: "", role: "Co-host", logoUrl: null }] })).toBeNull();
  });
  it("points to the schedule row and what is missing", () => {
    expect(firstGap({ ...full, schedule: [...full.schedule, { time: "", title: "Lunch" }] })).toEqual({ row: "schedule-1", message: "Schedule, row 2: Please add the time of this session." });
    expect(firstGap({ ...full, schedule: [{ time: "1 pm", title: "" }] })?.message).toContain("name of this session");
  });
  it("points to a speaker or sponsor without a name", () => {
    expect(firstGap({ ...full, speakers: [{ name: "", role: "Professor" }] })?.row).toBe("speaker-0");
    expect(firstGap({ ...full, partners: [{ name: " ", role: "Sponsor", logoUrl: "asset:partners/x.png" }] })?.row).toBe("partner-0");
  });
});

describe("sponsors on the event page", () => {
  it("keeps name, role and logo, and skips entries without a name", () => {
    expect(readEventPartners([{ name: " Acme ", role: "Sponsor", logoUrl: "asset:partners/a.png" }, { role: "Sponsor" }, null])).toEqual([{ name: "Acme", role: "Sponsor", logo: "asset:partners/a.png" }]);
    expect(readEventPartners(null)).toEqual([]);
  });
});
