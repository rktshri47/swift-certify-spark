import type { PublicEvent } from "@/lib/cergema.types";
import { cardPictures } from "@/lib/card-picture";
import { coverStyle } from "@/lib/picture-fit";
import summitHeroSmall from "@/assets/summit-hero-small.webp.asset.json";

/** The picture on an event card: the small copy first, then the full picture, then the default one. */
export function EventCardPicture({ event, className }: { event: Pick<PublicEvent, "heroImageUrl" | "cardImageUrl" | "content">; className: string }) {
  const list = cardPictures(event, summitHeroSmall.url);
  return <img loading="lazy" decoding="async" src={list[0]} alt="" style={event.heroImageUrl ? coverStyle(event.content.cover_fit) : undefined} className={className}
    onError={(e) => { const img = e.currentTarget; const next = list[list.indexOf(img.getAttribute("src") ?? "") + 1]; if (next) img.src = next; else img.hidden = true; }} />;
}
