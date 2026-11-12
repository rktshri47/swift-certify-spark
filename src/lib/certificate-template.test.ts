import { describe, expect, it } from "vitest";
import { defaultLayout, designForRole, parseLayout, PRESET_THEMES, type CertificateTemplate } from "./certificate-template";

const base: CertificateTemplate = { orientation: "landscape", backgroundUrl: "asset:main.png", layout: { ...defaultLayout, heading: "Certificate of Participation" } };

describe("designForRole", () => {
  it("keeps the main design for roles without their own", () => {
    expect(designForRole(base, "participant")).toBe(base);
    expect(designForRole(base, null)).toBe(base);
  });

  it("swaps background and title for a role with its own design", () => {
    const t = { ...base, layout: { ...base.layout, roleDesigns: { winner: { backgroundUrl: "asset:gold.png", heading: "Certificate of Excellence" } } } };
    const w = designForRole(t, "winner");
    expect(w.backgroundUrl).toBe("asset:gold.png");
    expect(w.layout.heading).toBe("Certificate of Excellence");
    expect(designForRole(t, "speaker").backgroundUrl).toBe("asset:main.png");
  });

  it("keeps the main background when only the title differs, and takes preset colours", () => {
    const p = PRESET_THEMES[0]!;
    const t = { ...base, layout: { ...base.layout, roleDesigns: { speaker: { backgroundUrl: null, heading: "Certificate of Appreciation" }, judge: { backgroundUrl: `preset:${p.id}` } } } };
    expect(designForRole(t, "speaker").backgroundUrl).toBe("asset:main.png");
    expect(designForRole(t, "judge").layout.name.color).toBe(p.ink);
    expect(designForRole(t, "judge").layout.heading).toBe("Certificate of Participation");
  });

  it("survives a saved layout round trip", () => {
    const layout = parseLayout({ ...defaultLayout, roleDesigns: { winner: { backgroundUrl: "preset:royal-gold" } } });
    expect(layout.roleDesigns?.["winner"]?.backgroundUrl).toBe("preset:royal-gold");
  });
});
