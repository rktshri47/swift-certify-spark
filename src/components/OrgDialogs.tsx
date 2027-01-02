import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { BadgeCheck, LoaderCircle, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { createMyWorkspace, getMyWorkspaceContact, sendWorkspaceOtp } from "@/lib/onboarding.functions";
import { getPublicPlanLimits } from "@/lib/cergema.functions";
import { confirmDemoPlanPayment, confirmLivePlanPayment, startPlanCheckout } from "@/lib/plan.functions";
import { setActiveOrgId } from "@/hooks/use-active-org";
import { planDay } from "@/lib/plan-validity";
import { PASS_LABEL, upgradePriceInr } from "@/lib/event-level";

export const TIER_LABEL: Record<string, string> = { free_community: "Free", pay_per_event: "Per event", institutional_pro: "Institution Pro", enterprise: "Enterprise" };

const CONFERENCE_PRO_INCLUDES = ["Paper submission: authors send abstracts from your event page", "Review: accept, ask for changes or decline each paper", "Decision emails: authors are told the result by email", "Souvenir book: made from the accepted papers"];

type PlanChoice = "pay_per_event" | "conference_pro_pass" | "institutional_pro" | "event_upgrade";

/** On Institution Pro the window renews the same plan for one more year; validTill is the running end date shown to the buyer.
 *  With `event`, it sells only that Standard event's upgrade to Conference Pro (the difference between the two passes). */
export function UpgradeDialog({ org, onClose, validTill, event, prefer }: { org: { id: string; name: string; tier: string }; onClose: () => void; validTill?: string | null; event?: { id: string; title: string } | null; prefer?: PlanChoice }) {
  const renew = org.tier === "institutional_pro" && !event;
  const limitsFn = useServerFn(getPublicPlanLimits); const start = useServerFn(startPlanCheckout); const confirm = useServerFn(confirmDemoPlanPayment); const confirmLive = useServerFn(confirmLivePlanPayment);
  const qc = useQueryClient();
  const lq = useQuery({ queryKey: ["public-plan-limits"], queryFn: () => limitsFn() });
  const [plan, setPlan] = useState<PlanChoice>(event ? "event_upgrade" : renew ? "institutional_pro" : prefer ?? "pay_per_event");
  const [order, setOrder] = useState<{ orderId: string; amountInr: number } | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [done, setDone] = useState(false);
  const l = lq.data;
  const all: { id: PlanChoice; name: string; note: string; price: number | null | undefined; per: string; limit: number | null | undefined }[] = [
    { id: "pay_per_event", name: PASS_LABEL.standard, note: "1 pass = 1 event · page, registration, fees, certificates", price: l?.pricePayPerEvent, per: "per event", limit: l?.payPerEvent },
    { id: "conference_pro_pass", name: PASS_LABEL.conference_pro, note: "1 pass = 1 event · everything in Standard, plus:", price: l?.priceConferencePro, per: "per event", limit: l?.conferencePro },
    { id: "institutional_pro", name: "Institution Pro", note: "Unlimited events for 1 year, with papers & souvenir", price: l?.pricePro, per: "per year", limit: l?.pro },
    { id: "event_upgrade", name: "Upgrade to Conference Pro", note: "You pay only the difference. Adds to this event:", price: upgradePriceInr(l?.pricePayPerEvent, l?.priceConferencePro), per: "this event", limit: l?.conferencePro },
  ];
  const options = all.filter((o) => event ? o.id === "event_upgrade" : renew ? o.id === "institutional_pro" : o.id !== "event_upgrade");
  const chosen = all.find((o) => o.id === plan); const isPass = plan === "pay_per_event" || plan === "conference_pro_pass";
  const eventId = event?.id ?? null;
  async function go() { setBusy(true); setMsg(""); try { const o = await start({ data: { organizationId: org.id, plan, eventId } });
    if (!o.demo) { const { openRazorpay } = await import("@/lib/razorpay-checkout"); const proof = await openRazorpay({ keyId: o.keyId, orderId: o.orderId, amountPaise: o.amountPaise, description: `${isPass || event ? chosen?.name : renew ? "Plan renewal" : "Plan upgrade"} — ${event?.title ?? org.name}` });
      if (!proof) { setMsg("Payment was cancelled."); return; } await confirmLive({ data: proof }); setDone(true); await qc.invalidateQueries(); return; }
    setOrder(o); } catch (e) { setMsg(e instanceof Error ? e.message : "Could not start payment."); } finally { setBusy(false); } }
  async function pay() { if (!order) return; setBusy(true); try { await confirm({ data: { organizationId: org.id, plan, eventId, orderId: order.orderId } }); setDone(true); await qc.invalidateQueries(); } catch { setMsg("Payment could not be confirmed."); } finally { setBusy(false); } }
  return <div className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4 backdrop-blur" role="dialog" aria-modal="true">
    <div className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl border bg-card p-6 shadow-xl">
      <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="font-display text-xl font-semibold">{event ? "Upgrade event" : renew ? "Renew plan" : "Passes & plans"}</h2><p className="line-clamp-2 break-words text-sm text-muted-foreground">{event?.title ?? org.name}</p></div><Button size="icon" variant="ghost" aria-label="Close" onClick={onClose}><X /></Button></div>
      {done ? <div className="mt-5"><p className="flex items-center gap-2 font-semibold text-primary"><BadgeCheck />{event ? "This event is now Conference Pro!" : isPass ? "Your pass is ready!" : "Your plan is now active!"}</p><p className="mt-1 text-sm text-muted-foreground">{event ? "Papers and the souvenir book are now open for this event." : isPass ? `1 ${chosen?.name} added. It is used when you make your next full event.` : "Institution Pro is now active on this workspace."}</p><Button className="mt-4 w-full" onClick={onClose}>Done</Button></div>
      : order ? <div className="mt-5"><p className="text-sm">Pay <strong>₹{order.amountInr.toLocaleString("en-IN")}</strong> for {chosen?.name}.</p><div className="mt-4 flex gap-2"><Button className="flex-1" disabled={busy} onClick={() => void pay()}>{busy && <LoaderCircle className="animate-spin" />}Pay (test)</Button><Button variant="outline" onClick={() => setOrder(null)}>Back</Button></div></div>
      : <div className="mt-5 space-y-2">{!event && <div className="flex items-center gap-3 rounded-2xl border border-dashed bg-muted/40 p-3"><div className="mr-auto"><p className="font-medium">{TIER_LABEL[org.tier] ?? org.tier}</p><p className="text-xs text-muted-foreground">{renew && validTill ? `Valid till ${planDay(validTill)}` : "Your plan now"}</p></div><span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">Current plan</span></div>}
        {!event && <p className="pt-1 text-xs font-semibold uppercase text-muted-foreground">{renew ? "Add 1 more year" : "Choose an option"}</p>}{options.map((o) => <label key={o.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-3 ${plan === o.id ? "border-primary ring-1 ring-primary" : ""}`}><input type="radio" name="plan" checked={plan === o.id} onChange={() => setPlan(o.id)} /><div className="mr-auto min-w-0"><p className="font-medium">{o.name}</p><p className="text-xs text-muted-foreground">{o.note}</p>{(o.id === "conference_pro_pass" || o.id === "event_upgrade") && <ul className="my-1 list-disc pl-4 text-xs text-muted-foreground">{CONFERENCE_PRO_INCLUDES.map((x) => <li key={x}>{x}</li>)}</ul>}{o.limit != null && <p className="text-xs text-muted-foreground">{o.id === "institutional_pro" ? `${o.limit.toLocaleString("en-IN")} certificates per month` : `Total ${o.limit.toLocaleString("en-IN")} certificates for the event`}</p>}</div><p className="shrink-0 text-right font-semibold">{o.price != null ? `₹${o.price.toLocaleString("en-IN")}` : "—"}<span className="block text-xs font-normal text-muted-foreground">{o.per}</span></p></label>)}
        {!event && <a href="/enterprise" className="flex items-center gap-3 rounded-2xl border p-3 hover:border-primary"><div className="mr-auto"><p className="font-medium">Enterprise</p><p className="text-xs text-muted-foreground">Unlimited events and branches</p></div><span className="text-sm font-semibold text-primary">Talk to us</span></a>}
        <Button className="mt-3 w-full" disabled={busy} onClick={() => void go()}>{busy && <LoaderCircle className="animate-spin" />}{event ? "Upgrade" : isPass ? "Buy pass" : renew ? "Renew plan" : "Choose Pro"}</Button></div>}
      {msg && <p role="status" className="mt-3 text-sm text-destructive">{msg}</p>}
    </div></div>;
}

export function WorkspaceDialog({ onClose }: { onClose: () => void }) {
  const create = useServerFn(createMyWorkspace);
  const contactFn = useServerFn(getMyWorkspaceContact);
  const sendOtp = useServerFn(sendWorkspaceOtp);
  const navigate = useNavigate(); const qc = useQueryClient();
  const cq = useQuery({ queryKey: ["my-workspace-contact"], queryFn: () => contactFn() });
  const saved = cq.data?.savedMobileHint ?? null;
  const [useNew, setUseNew] = useState(false);
  const [name, setName] = useState(""); const [mobile, setMobile] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null); const [code, setCode] = useState("");
  const [note, setNote] = useState(""); const [cooldown, setCooldown] = useState(0);
  const [err, setErr] = useState(""); const [saving, setSaving] = useState(false);
  const askNumber = !saved || useNew;
  const digits = mobile.replace(/\D/g, "").slice(-10);

  useEffect(() => { if (cooldown <= 0) return; const t = setTimeout(() => setCooldown((c) => c - 1), 1000); return () => clearTimeout(t); }, [cooldown]);

  async function requestCode() {
    setErr(""); setNote("");
    if (!/^[6-9]\d{9}$/.test(digits)) { setErr("Please enter a valid 10-digit mobile number."); return; }
    setSaving(true);
    try {
      const r = await sendOtp({ data: { mobile: digits } });
      if (!r.ok) { setErr(r.message); return; }
      setChallengeId(r.challengeId); setCode(""); setCooldown(30);
      setNote(r.sentBySms ? `A 4-digit code was sent to ${digits.slice(0, 2)}••••••${digits.slice(-2)}${r.sentByEmail ? " and to your email" : ""}.` : "We sent the 4-digit code to your email.");
    } catch { setErr("Could not send the code. Please try again."); } finally { setSaving(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    if (askNumber && !challengeId) { await requestCode(); return; }
    setSaving(true);
    try {
      const r = askNumber
        ? await create({ data: { name, mobile: digits, challengeId: challengeId!, code } })
        : await create({ data: { name, useSaved: true } });
      if (!r.ok) { setErr(r.message); return; }
      await qc.invalidateQueries();
      setActiveOrgId(r.organizationId); onClose(); void navigate({ to: "/admin" });
    } catch { setErr("Please check the name and details and try again."); } finally { setSaving(false); }
  }

  return <div className="fixed inset-0 z-50 grid place-items-center bg-background/80 p-4" role="dialog" aria-modal="true" aria-label="Start your free workspace">
    <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl border bg-card p-5 shadow-lg">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Start your free workspace</h2>
        <p className="text-sm text-muted-foreground">You can add your logo and team members later.</p></div>
        <Button type="button" size="icon" variant="ghost" onClick={onClose} aria-label="Close"><X /></Button></div>
      <label className="block text-sm font-medium">Name of your school, college, club or group<Input className="mt-1" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={120} placeholder="e.g. Green Valley Public School" /></label>

      {cq.isLoading ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Checking your saved number…</p>
      : !askNumber ? <div className="rounded-2xl border bg-muted/40 p-3 text-sm">
          <p className="flex items-center gap-2 font-medium"><BadgeCheck className="size-4 text-primary" />Contact number: +91 {saved}</p>
          <p className="mt-1 text-xs text-muted-foreground">Your saved number will be used. No code needed.</p>
          <button type="button" className="mt-2 text-xs font-medium text-primary" onClick={() => setUseNew(true)}>Use a different number for this workspace</button>
        </div>
      : <div className="space-y-3">
          <label className="block text-sm font-medium">{saved ? "New mobile number for this workspace" : "Your mobile number"}
            <Input className="mt-1" inputMode="numeric" value={mobile} disabled={!!challengeId} onChange={(e) => setMobile(e.target.value)} required placeholder="10-digit mobile number" />
            <span className="mt-1 block text-xs font-normal text-muted-foreground">We will send a 4-digit code to confirm this number.</span></label>
          {challengeId && <div>
            <p className="text-xs text-muted-foreground">{note}</p>
            <div className="mt-2"><InputOTP maxLength={4} value={code} onChange={setCode} inputMode="numeric" autoFocus><InputOTPGroup>{[0, 1, 2, 3].map((i) => <InputOTPSlot key={i} index={i} className="size-12 text-lg" />)}</InputOTPGroup></InputOTP></div>
            <div className="mt-2 flex flex-wrap gap-3 text-xs">
              <button type="button" className="font-medium text-primary disabled:text-muted-foreground" disabled={cooldown > 0 || saving} onClick={() => void requestCode()}>{cooldown > 0 ? `Send again in ${cooldown}s` : "Send a new code"}</button>
              <button type="button" className="font-medium text-primary" onClick={() => { setChallengeId(null); setCode(""); setNote(""); }}>Change number</button>
            </div></div>}
          {saved && <button type="button" className="text-xs font-medium text-primary" onClick={() => { setUseNew(false); setChallengeId(null); setCode(""); }}>Use my saved number instead</button>}
        </div>}

      {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
      <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" disabled={saving || cq.isLoading || (askNumber && !!challengeId && code.length !== 4)}>{saving && <LoaderCircle className="animate-spin" />}{askNumber && !challengeId ? "Send code" : "Create workspace"}</Button></div>
    </form></div>;
}
