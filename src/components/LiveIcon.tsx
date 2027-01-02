import type { Icon } from "@phosphor-icons/react";
import { Buildings, CalendarDots, Certificate, ChartLineUp, CurrencyInr, FileText, Gauge, GearSix, House, Scan, Tag, Ticket, Wallet } from "@phosphor-icons/react";

/** The small gesture each icon makes when its row is pointed at. Anything not listed hops. */
const MOVE = new Map<Icon, string>([
  [GearSix, "turn"], [Gauge, "tilt"], [Ticket, "tilt"], [Tag, "tilt"], [Wallet, "tilt"], [FileText, "tilt"], [Certificate, "swing"], [Scan, "focus"],
  [CurrencyInr, "flip"], [CalendarDots, "hop"], [Buildings, "hop"], [House, "hop"], [ChartLineUp, "hop"],
]);

/** Two-tone at rest, solid while its link is open or pointed at, with a short gesture of its own. */
export function LiveIcon({ icon: I, className = "size-5" }: { icon: Icon; className?: string }) {
  return <span aria-hidden data-move={MOVE.get(I) ?? "hop"} className={`live-icon ${className}`}><I weight="duotone"/><I weight="fill"/></span>;
}
