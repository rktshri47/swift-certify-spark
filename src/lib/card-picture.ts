/** How storage shrinks a cover for an event card: wide enough for a sharp phone screen, same shape, sent as WebP. The saved picture is not touched. */
export const CARD_PICTURE = { width: 800, resize: "contain", quality: 75 } as const;

/** What an event card tries to show, in order. */
export function cardPictures(event: { heroImageUrl: string | null; cardImageUrl?: string | null }, fallback: string): string[] {
  return [...new Set([event.cardImageUrl, event.heroImageUrl, fallback].filter((u): u is string => !!u))];
}
