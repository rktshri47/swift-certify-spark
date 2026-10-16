import { forwardRef, useEffect, useState, type ReactNode } from "react";
import { CalendarDays, CheckCircle2, LoaderCircle, MapPin } from "lucide-react";
import { roleLabel } from "@/lib/participant-roles";

export type PassData = {
  registrationId: string; name: string; nameLocal: string | null; organization: string | null; designation: string | null;
  role: string; roleDetail: string | null; photoUrl: string | null; checkedIn: boolean;
  eventTitle: string; startDate: string; endDate: string; venue: string | null; orgName: string; orgLogo: string | null;
};

const when = (s: string, e: string) => {
  const d = new Date(s); const end = new Date(e);
  const day = d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const t = (x: Date) => x.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  return `${day} · ${t(d)} – ${t(end)}`;
};

/** Compact badge-size pass. `photoSlot` replaces the initials when there is no photo (e.g. an upload button). */
export const EntryPassCard = forwardRef<HTMLElement, { pass: PassData; photoSlot?: ReactNode }>(function EntryPassCard({ pass, photoSlot }, ref) {
  const [qr, setQr] = useState("");
  // Low error correction + big modules = fewer, larger squares that scan easily on any phone.
  useEffect(() => { void import("qrcode").then((m) => m.default.toDataURL(pass.registrationId, { errorCorrectionLevel: "L", margin: 2, width: 360, color: { dark: "#000000", light: "#ffffff" } })).then(setQr); }, [pass.registrationId]);
  const initials = pass.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const special = pass.role !== "participant";
  return <article ref={ref} className="entry-pass mx-auto w-full max-w-[20rem] overflow-hidden rounded-md border bg-card text-card-foreground shadow-lg">
    <header className="flex items-center gap-2 bg-primary px-3 py-2 text-primary-foreground">
      {pass.orgLogo ? <img src={pass.orgLogo} alt="" crossOrigin="anonymous" className="size-8 shrink-0 rounded-sm bg-background object-contain p-0.5" /> : null}
      <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{pass.orgName}</p><p className="text-[10px] uppercase tracking-wider opacity-80">Entry pass</p></div>
    </header>
    <div className="px-4 py-3">
      <h2 className="text-center font-display text-sm font-semibold leading-snug">{pass.eventTitle}</h2>
      <p className="mt-1 flex items-center justify-center gap-1 text-[11px] text-muted-foreground"><CalendarDays className="size-3 shrink-0" />{when(pass.startDate, pass.endDate)}</p>
      {pass.venue && <p className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground"><MapPin className="size-3 shrink-0" />{pass.venue}</p>}
      <div className="mt-3 flex items-center gap-3">
        <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-md border-2 border-primary/40 bg-muted">
          {pass.photoUrl ? <img src={pass.photoUrl} alt={`Photo of ${pass.name}`} crossOrigin="anonymous" className="size-full object-cover" /> : <span className="font-display text-2xl font-semibold text-primary">{initials}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-words font-display text-base font-semibold leading-tight">{pass.name}</p>
          {pass.nameLocal && <p className="text-xs text-muted-foreground">{pass.nameLocal}</p>}
          {(pass.designation || pass.organization) && <p className="mt-0.5 text-xs text-muted-foreground">{[pass.designation, pass.organization].filter(Boolean).join(" · ")}</p>}
          <span className={`mt-1.5 inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${special ? "bg-accent text-accent-foreground" : "bg-primary/10 text-primary"}`}>{roleLabel(pass.role)}{pass.roleDetail ? ` · ${pass.roleDetail}` : ""}</span>
        </div>
      </div>
      {!pass.photoUrl && photoSlot ? <div className="mt-3">{photoSlot}</div> : null}
      <div className="mx-auto mt-3 aspect-square w-40 rounded-md border bg-background">{qr ? <img src={qr} alt="Entry QR code" className="size-full" style={{ imageRendering: "pixelated" }} /> : <LoaderCircle className="mx-auto mt-16 animate-spin" />}</div>
      <p className="mt-1.5 text-center font-mono text-base font-semibold tracking-widest">{pass.registrationId}</p>
      {pass.checkedIn && <p className="mt-1 flex items-center justify-center gap-1 text-xs font-semibold text-primary"><CheckCircle2 className="size-3.5" />Checked in</p>}
    </div>
    <footer className="border-t bg-muted/50 px-3 py-2 text-[10px] leading-4 text-muted-foreground">
      <p>• Show this pass and a photo ID at the gate. Valid for one person only.</p>
      <p>• Scan at the gate is needed to get your certificate.</p>
    </footer>
  </article>;
});
