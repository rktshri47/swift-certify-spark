import { describe, expect, it } from "vitest";
import { signCardCover } from "./cergema.functions";
import { cardPictures } from "./card-picture";
import type { PublicEvent } from "./cergema.types";

const admin = (smallWorks: boolean) => ({ storage: { from: () => ({ createSignedUrl: async (path: string, _s: number, o?: { transform?: { width: number } }) =>
  o?.transform ? { data: smallWorks ? { signedUrl: `https://small/${path}?w=${o.transform.width}` } : null } : { data: { signedUrl: `https://full/${path}` } } }) } });
const event = (heroImageUrl: string | null) => ({ heroImageUrl }) as PublicEvent;

describe("pictures on event cards", () => {
  it("uses the small copy and keeps the full picture as a backup", async () => {
    const e = await signCardCover(admin(true), event("asset:covers/a.png"));
    expect(cardPictures(e, "/default.webp")).toEqual(["https://small/covers/a.png?w=800", "https://full/covers/a.png", "/default.webp"]);
  });
  it("still shows the full picture when storage cannot make a small one", async () => {
    expect(cardPictures(await signCardCover(admin(false), event("asset:covers/a.png")), "/default.webp")).toEqual(["https://full/covers/a.png", "/default.webp"]);
  });
  it("leaves linked and missing pictures as they are", async () => {
    expect(cardPictures(await signCardCover(admin(true), event("https://site/x.jpg")), "/default.webp")).toEqual(["https://site/x.jpg", "/default.webp"]);
    expect(cardPictures(await signCardCover(admin(true), event(null)), "/default.webp")).toEqual(["/default.webp"]);
  });
});
