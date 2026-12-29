import type { Icon } from "@phosphor-icons/react";
import { ArrowRight, BookOpenText, Buildings, CalendarDots, CalendarPlus, Certificate, ChartLineUp, Coins, Copy, CurrencyInr, DeviceMobile, EnvelopeSimple, FileArrowUp, FileText, Gauge, GearSix, House, IdentificationCard, ImageSquare, Info, MapPin, Package, QrCode, Scan, SealCheck, ShieldCheck, SquaresFour, Tag, Ticket, Translate, UserCircle, UsersFour, UsersThree, Wallet } from "@phosphor-icons/react";

/** The small gesture each icon makes, once, when its row is pointed at or tapped. Anything not listed hops. */
const MOVE = new Map<Icon, string>([
  [GearSix, "turn"], [Gauge, "tilt"], [Ticket, "tilt"], [Certificate, "swing"], [Tag, "swing"], [IdentificationCard, "swing"],
  [Scan, "focus"], [QrCode, "focus"], [CurrencyInr, "flip"], [Coins, "flip"],
  [CalendarDots, "hop"], [CalendarPlus, "hop"], [House, "bounce"], [Buildings, "bounce"], [Package, "bounce"], [MapPin, "bounce"],
  [UsersThree, "nod"], [UsersFour, "nod"], [UserCircle, "nod"], [Info, "nod"], [Wallet, "wiggle"], [DeviceMobile, "wiggle"], [EnvelopeSimple, "wiggle"],
  [SealCheck, "stamp"], [ShieldCheck, "stamp"], [SquaresFour, "stamp"], [ChartLineUp, "draw"], [FileText, "draw"], [ImageSquare, "draw"], [Translate, "draw"],
  [BookOpenText, "open"], [Copy, "slide"], [ArrowRight, "slide"], [FileArrowUp, "lift"],
]);

/** Two-tone at rest, solid while its link is open or pointed at, with a short gesture of its own. */
export function LiveIcon({ icon: I, className = "size-5" }: { icon: Icon; className?: string }) {
  return <span aria-hidden data-move={MOVE.get(I) ?? "hop"} className={`live-icon ${className}`}><I weight="duotone"/><I weight="fill"/></span>;
}
