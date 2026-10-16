import { useEffect, useState } from "react";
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

export function EntryPassCard({ pass }: { pass: PassData }) {
  const [qr, setQr] = useState("");
  useEffect(() => { void import("qrcode").then((m) => m.default.toDataURL(pass.registrationId, { margin: 1, width: 480 })).then(setQr); }, [pass.registrationId]);
  const initials = pass.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const special = pass.role !== "participant";
  return <article className="entry-pass mx-auto w-full max-w-sm overflow-hidden rounded-md border bg-card text-card-foreground shadow-xl">
    <header className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-foreground">
      {pass.orgLogo ? <img src={pass.orgLogo} alt="" className="size-10 shrink-0 rounded-sm bg-background object-contain p-0.5" /> : null}
      <div className="min-w-0"><p className="truncate text-sm font-semibold">{pass.orgName}</p><p className="text-xs uppercase tracking-wider opacity-80">Entry pass</p></div>
    </header>
    <div className="p-5 text-center">
      <h2 className="font-display text-lg font-semibold leading-snug">{pass.eventTitle}</h2>
      <p className="mt-2 flex items-center justify-center gap-1 text-xs text-muted-foreground"><CalendarDays className="size-3.5 shrink-0" />{when(pass.startDate, pass.endDate)}</p>
      {pass.venue && <p className="mt-1 flex items-center justify-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3.5 shrink-0" />{pass.venue}</p>}
      <div className="mx-auto mt-5 grid size-28 place-items-center overflow-hidden rounded-md border-2 border-primary/40 bg-muted">
        {pass.photoUrl ? <img src={pass.photoUrl} alt={`Photo of ${pass.name}`} className="size-full object-cover" /> : <span className="font-display text-3xl font-semibold text-primary">{initials}</span>}
      </div>
      <p className="mt-3 break-words font-display text-xl font-semibold">{pass.name}</p>
      {pass.nameLocal && <p className="text-sm text-muted-foreground">{pass.nameLocal}</p>}
      {(pass.designation || pass.organization) && <p className="mt-1 text-sm text-muted-foreground">{[pass.designation, pass.organization].filter(Boolean).join(" · ")}</p>}
      <span className={`mt-3 inline-block rounded-md px-3 py-1 text-xs font-semibold uppercase tracking-wide ${special ? "bg-accent text-accent-foreground" : "bg-primary/10 text-primary"}`}>{roleLabel(pass.role)}{pass.roleDetail ? ` · ${pass.roleDetail}` : ""}</span>
      <div className="mx-auto mt-5 aspect-square w-52 rounded-md border bg-background p-2">{qr ? <img src={qr} alt="Entry QR code" className="size-full" /> : <LoaderCircle className="mx-auto mt-20 animate-spin" />}</div>
      <p className="mt-3 font-mono text-lg font-semibold tracking-widest">{pass.registrationId}</p>
      {pass.checkedIn && <p className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary"><CheckCircle2 className="size-4" />Checked in</p>}
    </div>
    <footer className="border-t bg-muted/50 px-4 py-3 text-left text-[11px] leading-5 text-muted-foreground">
      <p>• Show this pass and a photo ID at the gate.</p>
      <p>• This pass is valid for one person only.</p>
      <p>• Scan at the gate is needed to get your certificate.</p>
    </footer>
  </article>;
}
