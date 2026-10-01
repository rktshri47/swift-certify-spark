import { BadgeCheck } from "lucide-react";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return <div className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-md bg-primary text-primary-foreground"><BadgeCheck className="size-5" /></span>{!compact && <span className="font-display text-xl font-semibold">CerGeMA</span>}</div>;
}