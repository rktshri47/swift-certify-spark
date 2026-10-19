// Shared, browser-safe rules for abstracts (used by the form, the organizer desk and the server).
export const AI_EXTRACT_COST = 2;

export function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

export type Badge = "ready" | "attention" | "action";

type Input = {
  title: string; abstractText: string; authorAffiliation: string | null;
  coAuthors: { name: string; affiliation: string }[]; hasFigure: boolean; figureCaption: string | null;
  keywords: string[]; wordLimit: number;
};

/** Green = ready for souvenir, Yellow = small gap the organizer can fix, Red = abstract body missing or too long. */
export function abstractBadge(a: Input): { badge: Badge; issues: string[] } {
  const words = countWords(a.abstractText);
  if (!a.title.trim() || words < 30) return { badge: "action", issues: ["Abstract text is missing"] };
  if (words > a.wordLimit) return { badge: "action", issues: [`Abstract is ${words} words (limit ${a.wordLimit})`] };
  const issues: string[] = [];
  if (!a.authorAffiliation?.trim()) issues.push("Author's institution missing");
  if (a.coAuthors.some((c) => !c.affiliation?.trim())) issues.push("Co-author's institution missing");
  if (a.hasFigure && !a.figureCaption?.trim()) issues.push("Picture caption missing");
  if (a.keywords.length === 0) issues.push("No keywords");
  return { badge: issues.length ? "attention" : "ready", issues };
}
