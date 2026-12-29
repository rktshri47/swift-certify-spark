import { CalendarPlus, Plus, Scan, SealCheck } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";

// The same three steps the home page promises.
const STEPS = [
  { icon: CalendarPlus, title: "Create your event", text: "Add the details, your logo and partners. Share one link for registration." },
  { icon: Scan, title: "Welcome people at the gate", text: "Scan each entry pass with any phone." },
  { icon: SealCheck, title: "Certificates, instantly", text: "Every attendee gets a certificate anyone can verify online." },
];

/** What a new organizer sees in place of empty charts, until the first event exists. */
export function FirstEventGuide({ onCreate }: { onCreate: () => void }) {
  return <section aria-labelledby="first-event" className="mt-6 rounded-2xl border bg-card p-6 sm:p-8">
    <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 id="first-event" className="font-display text-2xl font-semibold">Create your first event</h2><p className="mt-1 text-sm text-muted-foreground">Set up registration, gate check-in and certificates in a few steps.</p></div><Button onClick={onCreate}><Plus/>New event</Button></div>
    <ol className="mt-7 grid gap-6 border-t pt-7 md:grid-cols-3 md:gap-8">{STEPS.map(({ icon: Icon, title, text }, i) => <li key={title} className={i ? "opacity-70" : ""}><div className="flex items-center gap-3"><span className={`grid size-8 place-items-center rounded-full text-sm font-semibold ${i ? "border" : "bg-primary text-primary-foreground"}`}>{i + 1}</span><Icon weight="duotone" className="size-6 text-primary"/></div><h3 className="mt-4 font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{text}</p></li>)}</ol>
  </section>;
}
