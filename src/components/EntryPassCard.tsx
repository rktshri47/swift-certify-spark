import { forwardRef, useEffect, useState, type ReactNode } from "react";
import { CalendarDays, CheckCircle2, LoaderCircle, MapPin } from "@/components/icons";
import { eventWhen } from "@/lib/event-dates";
import { roleLabel } from "@/lib/participant-roles";

export type PassPartner = { name: string; role: string; logo: string | null };
export type PassData = {
  registrationId: string; name: string; nameLocal: string | null; organization: string | null; designation: string | null;
  role: string; roleDetail: string | null; photoUrl: string | null; checkedIn: boolean;
  eventTitle: string; startDate: string; endDate: string; venue: string | null; orgName: string; orgLogo: string | null;
  partners?: PassPartner[]; poweredBy?: boolean;
};

/** Badge-style pass: photo, bold name, clear role badge, QR, partner logos, 3-line rules. Without a photo the QR is the largest item. */
export const EntryPassCard = forwardRef<HTMLElement, { pass: PassData; photoSlot?: ReactNode }>(function EntryPassCard({ pass, photoSlot }, ref) {
  // Drawn as shapes, not dots, so it stays sharp on screen, in print and in the saved picture.
  const [qr, setQr] = useState("");
  useEffect(() => { void import("qrcode").then((m) => m.default.toString(pass.registrationId, { type: "svg", errorCorrectionLevel: "M", margin: 3, color: { dark: "#000000", light: "#ffffff" } })).then((svg) => setQr(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`)); }, [pass.registrationId]);
  const initials = pass.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const special = pass.role !== "participant";
  const partners = pass.partners ?? [];
  return <article ref={ref} className="entry-pass m-0 w-full max-w-[20rem] overflow-hidden rounded-lg border bg-card text-card-foreground shadow-lg">
    <header className="bg-primary px-4 pb-3 pt-2.5 text-center text-primary-foreground">
      <div className="flex items-center justify-center gap-2">
        {pass.orgLogo ? <img src={pass.orgLogo} alt="" crossOrigin="anonymous" className="size-7 shrink-0 rounded-sm bg-background object-contain p-0.5" /> : null}
        <p title={pass.orgName} className="line-clamp-2 min-w-0 break-words text-xs font-semibold leading-snug">{pass.orgName}</p>
      </div>
      <h2 className="mt-1.5 font-display text-lg font-extrabold leading-snug tracking-tight">{pass.eventTitle}</h2>
    </header>

    <div className="px-4 pb-3 pt-4 text-center">
      <div className={`relative mx-auto grid place-items-center overflow-hidden rounded-md border-4 border-background bg-muted shadow-md ring-2 ring-primary/40 ${pass.photoUrl || photoSlot ? "h-40 w-32" : "size-16"}`}>
        {pass.photoUrl ? <img src={pass.photoUrl} alt={`Photo of ${pass.name}`} crossOrigin="anonymous" className="size-full object-cover" /> : <span className={`font-display font-bold text-primary ${photoSlot ? "text-4xl" : "text-xl"}`}>{initials}</span>}
        {!pass.photoUrl && photoSlot ? <div className="absolute inset-x-0 bottom-0">{photoSlot}</div> : null}
      </div>
      <p className="mt-3 break-words font-display text-xl font-bold leading-tight">{pass.name}</p>
      {pass.nameLocal && <p className="text-sm font-semibold text-muted-foreground">{pass.nameLocal}</p>}
      {(pass.designation || pass.organization) && <p className="mt-0.5 text-xs text-muted-foreground">{[pass.designation, pass.organization].filter(Boolean).join(" · ")}</p>}
      <span className={`mt-2 inline-block rounded-md px-4 py-1 text-xs font-bold uppercase tracking-widest ${special ? "bg-accent text-accent-foreground" : "bg-primary text-primary-foreground"}`}>{roleLabel(pass.role)}{pass.roleDetail ? ` · ${pass.roleDetail}` : ""}</span>

      <div className={`mt-3 flex items-center justify-center gap-3 ${pass.photoUrl ? "" : "flex-col"}`}>
        <div className={`grid shrink-0 place-items-center overflow-hidden rounded-sm border bg-white ${pass.photoUrl ? "size-28" : "size-44"}`}>{qr ? <img src={qr} alt="Entry QR code" className="size-full" /> : <LoaderCircle className="animate-spin text-black" />}</div>
        <div className={pass.photoUrl ? "min-w-0 flex-1 text-left" : "w-full min-w-0 [&>p]:justify-center"}>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Registration ID</p>
          <p className={`font-mono font-bold ${pass.photoUrl ? "text-[13px]" : "text-sm tracking-wider"}`}>{pass.registrationId}</p>
          {pass.checkedIn && <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-primary"><CheckCircle2 className="size-3.5" />Checked in</p>}
          <p className="mt-1.5 flex items-start gap-1 text-[10px] leading-tight"><CalendarDays className="mt-px size-3 shrink-0 text-primary" />{eventWhen(pass.startDate, pass.endDate)}</p>
          {pass.venue && <p className="mt-1 flex items-start gap-1 text-[10px] leading-tight"><MapPin className="mt-px size-3 shrink-0 text-primary" />{pass.venue}</p>}
        </div>
      </div>
    </div>

    {partners.length > 0 && <div className="border-t px-3 py-2">
      <p className="text-center text-[9px] uppercase tracking-wider text-muted-foreground">In association with</p>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
        {partners.map((p, i) => <div key={i} className="flex items-center gap-1" title={p.role || undefined}>
          {p.logo ? <img src={p.logo} alt={p.name} crossOrigin="anonymous" className="h-6 max-w-16 object-contain" /> : <span className="text-[10px] font-semibold">{p.name}</span>}
        </div>)}
      </div>
    </div>}

    <footer className="border-t bg-muted/50 px-3 py-1.5 text-[9px] leading-[13px] text-muted-foreground">
      <p>• Show this pass and a photo ID at the gate.</p>
      <p>• Valid for one person only. Not transferable.</p>
      <p>• Scan at the gate is needed to get your certificate.</p>
      {pass.poweredBy && <p className="mt-1 border-t pt-1 text-center tracking-wide">Powered by Utsara · A Mangal Hands Initiative</p>}
    </footer>
  </article>;
});
