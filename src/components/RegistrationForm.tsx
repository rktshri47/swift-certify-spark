import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { useSessionEmail } from "@/hooks/use-session";
import { CheckCircle2, Eye, LayoutDashboard, EyeOff, LoaderCircle, MailCheck, Smartphone } from "lucide-react";
import { expressRegister, getMyEventRegistration, resendRegistrationOtp, startRegistration, verifyRegistrationOtp } from "@/lib/registration.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import type { PublicEvent } from "@/lib/cergema.types";

/** Simple sign-up: details + password, one code to email and mobile, then straight to My account. Fee and papers are handled there. */
export function RegistrationForm({ eventId }: { eventId: string; fee?: PublicEvent["fee"] }) {
  const email = useSessionEmail();
  return email ? <SignedInRegistration key={email} eventId={eventId} /> : <GuestRegistrationForm eventId={eventId} />;
}

/** Signed-in visitor: show "already registered" or a prefilled 1-click registration (no OTP, no password). */
function SignedInRegistration({ eventId }: { eventId: string }) {
  const load = useServerFn(getMyEventRegistration); const register = useServerFn(expressRegister);
  const navigate = useNavigate();
  const [state, setState] = useState<Awaited<ReturnType<typeof getMyEventRegistration>> | null>(null);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  useEffect(() => { void load({ data: { eventId } }).then(setState).catch(() => setMessage("Could not check your registration.")); }, [eventId]);
  if (!state) return <div className="flex justify-center py-6 text-muted-foreground"><LoaderCircle className="animate-spin" /></div>;
  if (state.registered) return <div className="rounded-md bg-primary/10 p-5 text-center"><CheckCircle2 className="mx-auto size-10 text-primary" /><h3 className="mt-3 font-semibold">You are already registered</h3><p className="mt-1 font-mono text-sm font-semibold">{state.registrationId}</p><p className="mt-2 text-sm text-muted-foreground">Your pass, fee and paper submission are in My account.</p><Button asChild className="mt-4 w-full"><Link to="/dashboard"><LayoutDashboard />Open My account</Link></Button></div>;
  const p = state.profile;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMessage("");
    const f = new FormData(e.currentTarget);
    try {
      const r = await register({ data: { eventId, nameEnglish: String(f.get("nameEnglish")), mobile: String(f.get("mobile")).replace(/[\s()-]/g, ""), organization: String(f.get("organization") ?? "") } });
      if (r.ok) { void navigate({ to: "/dashboard" }); return; }
      setMessage(r.message); if ("already" in r) setState({ registered: true, registrationId: "", profile: null });
    } catch { setMessage("Check your details and try again."); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="space-y-4">
    <p className="rounded-md bg-muted p-3 text-sm">Signed in as <strong>{p?.email}</strong>. Check your details and register in one click.</p>
    <div><Label htmlFor="nameEnglish">Full name</Label><Input id="nameEnglish" name="nameEnglish" required minLength={2} defaultValue={p?.name} className="mt-1.5 h-11" /></div>
    <div><Label htmlFor="mobile">Mobile</Label><Input id="mobile" name="mobile" type="tel" required defaultValue={p?.mobile} className="mt-1.5 h-11" placeholder="+91 98…" /></div>
    <div><Label htmlFor="organization">School or organization</Label><Input id="organization" name="organization" defaultValue={p?.organization} className="mt-1.5 h-11" /></div>
    {message && <p role="status" className="text-sm text-destructive">{message}</p>}
    <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Register now</Button>
    <p className="text-center text-xs text-muted-foreground">No code or password needed — you are already signed in.</p>
  </form>;
}

function GuestRegistrationForm({ eventId }: { eventId: string }) {
  const start = useServerFn(startRegistration); const verify = useServerFn(verifyRegistrationOtp); const resend = useServerFn(resendRegistrationOtp);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [code, setCode] = useState("");
  const [done, setDone] = useState<{ id: string; note: string } | null>(null);
  const [pending, setPending] = useState<{ registrationId: string; challengeId: string; emailHint: string; mobileHint: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [creds, setCreds] = useState({ email: "", password: "" });
  const [showPw, setShowPw] = useState(false); const [already, setAlready] = useState(false);
  useEffect(() => { if (cooldown <= 0) return; const t = window.setInterval(() => setCooldown((v) => Math.max(0, v - 1)), 1000); return () => window.clearInterval(t); }, [cooldown]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? ""); const confirm = String(form.get("confirm") ?? "");
    if (password !== confirm) { setMessage("The two passwords do not match."); setBusy(false); return; }
    const email = String(form.get("email")).trim().toLowerCase();
    try {
      const r = await start({ data: { eventId, nameEnglish: String(form.get("nameEnglish")), nameLocal: "", mobile: String(form.get("mobile")).replace(/[\s()-]/g, ""), email, organization: String(form.get("organization")) } });
      setAlready(!r.ok && "alreadyRegistered" in r && !!r.alreadyRegistered);
      if (r.ok) { setCreds({ email, password }); setPending(r); setCooldown(60); setMessage("The same code was sent to both contacts."); } else setMessage(r.message);
    } catch { setMessage("Check your details and try again."); } finally { setBusy(false); }
  }

  async function confirm() {
    if (!pending || code.length !== 4) return; setBusy(true); setMessage("");
    try {
      const r = await verify({ data: { registrationId: pending.registrationId, challengeId: pending.challengeId, code, password: creds.password } });
      if (!r.ok) { setMessage(r.message); return; }
      const { supabase } = await import("@/integrations/supabase/client");
      const { error } = await supabase.auth.signInWithPassword(creds);
      if (!error) { void navigate({ to: "/dashboard" }); return; }
      setDone({ id: r.certificateId, note: r.account === "exists" ? "You already have an account with this email. Sign in with your existing password to see this event in My account." : "Your registration is confirmed. Sign in to see the next steps." });
    } catch { setMessage("Something went wrong. Please try again."); } finally { setBusy(false); }
  }

  async function sendAgain() {
    if (!pending || cooldown > 0) return; setBusy(true); setMessage("");
    const r = await resend({ data: { registrationId: pending.registrationId, challengeId: pending.challengeId } });
    setMessage(r.ok ? "A new code was sent to both contacts." : r.message); if (r.ok) { setCode(""); setCooldown(60); } setBusy(false);
  }

  if (done) return <div className="rounded-md bg-primary/10 p-6 text-center"><CheckCircle2 className="mx-auto size-10 text-primary" /><h3 className="mt-3 font-semibold">You're registered</h3><p className="mt-1 font-mono text-lg font-semibold">{done.id}</p><p className="mt-2 text-sm text-muted-foreground">{done.note}</p><Button asChild className="mt-4 w-full"><a href="/auth">Sign in to My account</a></Button></div>;

  if (pending) return <div><h3 className="font-semibold">Confirm your contacts</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">Enter the 4-digit code sent to your email and mobile. It expires in 10 minutes.</p><div className="mt-4 space-y-2 text-sm"><p className="flex items-center gap-2"><MailCheck className="size-4 text-primary" />{pending.emailHint}</p><p className="flex items-center gap-2"><Smartphone className="size-4 text-primary" />{pending.mobileHint}</p></div><InputOTP maxLength={4} value={code} onChange={setCode} inputMode="numeric" containerClassName="mt-6 justify-center"><InputOTPGroup>{[0, 1, 2, 3].map((i) => <InputOTPSlot key={i} index={i} className="size-12 text-lg" />)}</InputOTPGroup></InputOTP><Button type="button" size="lg" className="mt-5 w-full" disabled={busy || code.length !== 4} onClick={() => void confirm()}>{busy && <LoaderCircle className="animate-spin" />}Confirm registration</Button><Button type="button" variant="ghost" className="mt-2 w-full" disabled={busy || cooldown > 0} onClick={() => void sendAgain()}>{cooldown > 0 ? `Send again in ${cooldown}s` : "Send a new code"}</Button>{message && <p role="status" className="mt-3 rounded-md bg-muted p-3 text-sm">{message}</p>}</div>;

  return <form onSubmit={submit} className="space-y-4">
    <div><Label htmlFor="nameEnglish">Full name</Label><Input id="nameEnglish" name="nameEnglish" required minLength={2} className="mt-1.5 h-11" placeholder="As it should appear on your certificate" /></div>
    <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="mobile">Mobile</Label><Input id="mobile" name="mobile" type="tel" required className="mt-1.5 h-11" placeholder="+91 98…" /></div><div><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required className="mt-1.5 h-11" placeholder="you@example.com" /></div></div>
    <div><Label htmlFor="organization">School or organization</Label><Input id="organization" name="organization" className="mt-1.5 h-11" /></div>
    <div className="grid gap-4 sm:grid-cols-2">{(["password", "confirm"] as const).map((n) => <div key={n}><Label htmlFor={n}>{n === "password" ? "Create a password" : "Repeat password"}</Label><div className="relative mt-1.5"><Input id={n} name={n} type={showPw ? "text" : "password"} required minLength={6} autoComplete="new-password" className="h-11 pr-11" placeholder="At least 6 characters" /><button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground">{showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div></div>)}</div>
    {message && <div role="status" className="text-sm text-destructive"><p>{message}</p>{already && <Button asChild size="sm" className="mt-2"><a href="/auth">Sign in to My account</a></Button>}</div>}
    <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Send verification code</Button>
    <p className="text-center text-xs leading-5 text-muted-foreground">After you confirm the code, you go straight to My account. Fee, entry pass and paper submission are all there. Already have an account? Use the same email and password.</p>
  </form>;
}
