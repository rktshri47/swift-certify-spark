import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link, useNavigate } from "@tanstack/react-router";
import { useSessionEmail } from "@/hooks/use-session";
import { friendlyAuthError, readAuthReturn, withoutAuthReturn } from "@/lib/auth-return";
import { CheckCircle2, Eye, LayoutDashboard, EyeOff, LoaderCircle, MailCheck, Smartphone } from "@/components/icons";
import { expressRegister, getMyEventRegistration, resendRegistrationOtp, startRegistration, verifyRegistrationOtp } from "@/lib/registration.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import type { PublicEvent } from "@/lib/cergema.types";

/** Simple sign-up: details + password, one code to email and mobile, then straight to My account. Fee and papers are handled there. */
export function RegistrationForm({ eventId, groupToken }: { eventId: string; fee?: PublicEvent["fee"]; /** From a group invite link: the person joins that group too. */ groupToken?: string }) {
  const email = useSessionEmail();
  const group = groupToken ? { groupToken } : {};
  return email ? <SignedInRegistration key={email} eventId={eventId} {...group} /> : <GuestRegistrationForm eventId={eventId} {...group} />;
}

/** Signed-in visitor: show "already registered" or a prefilled 1-click registration (no OTP, no password). */
function SignedInRegistration({ eventId, groupToken }: { eventId: string; groupToken?: string }) {
  const load = useServerFn(getMyEventRegistration); const register = useServerFn(expressRegister);
  const navigate = useNavigate();
  const [state, setState] = useState<Awaited<ReturnType<typeof getMyEventRegistration>> | null>(null);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [editing, setEditing] = useState(false);
  useEffect(() => { void load({ data: { eventId } }).then(setState).catch(() => setMessage("Could not check your registration.")); }, [eventId]);
  if (!state) return <div className="flex justify-center py-6 text-muted-foreground"><LoaderCircle className="animate-spin" /></div>;
  if (state.registered) return <div className="rounded-2xl bg-primary/10 p-5 text-center"><CheckCircle2 className="mx-auto size-10 text-success" /><h3 className="mt-3 font-semibold">You are already registered</h3><p className="mt-1 font-mono text-sm font-semibold">{state.registrationId}</p><p className="mt-2 text-sm text-muted-foreground">Your pass, fee and paper submission are in My account.</p><Button asChild className="mt-4 w-full"><Link to="/dashboard"><LayoutDashboard />Open My account</Link></Button></div>;
  const p = state.profile;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setMessage("");
    const f = new FormData(e.currentTarget);
    try {
      const r = await register({ data: { eventId, nameEnglish: String(f.get("nameEnglish")), mobile: String(f.get("mobile")).replace(/[\s()-]/g, ""), organization: String(f.get("organization") ?? ""), ...(groupToken ? { groupToken } : {}) } });
      if (r.ok) { void navigate({ to: "/dashboard" }); return; }
      setMessage(r.message); if ("already" in r) setState({ registered: true, registrationId: "", profile: null });
    } catch { setMessage("Check your details and try again."); } finally { setBusy(false); }
  }
  const complete = !!(p?.name && p.name.length >= 2 && p.mobile);
  const showFields = editing || !complete;
  return <form onSubmit={submit} className="space-y-4">
    <p className="rounded-2xl bg-muted p-3 text-sm">Signed in as <strong>{p?.email}</strong>.</p>
    {showFields ? <>
      <div><Label htmlFor="nameEnglish">Full name (as on certificate)</Label><Input id="nameEnglish" name="nameEnglish" required minLength={2} defaultValue={p?.name} className="mt-1.5 h-11" /></div>
      <div><Label htmlFor="mobile">Mobile (for entry pass)</Label><Input id="mobile" name="mobile" type="tel" required defaultValue={p?.mobile} className="mt-1.5 h-11" placeholder="+91 98…" /></div>
      <div><Label htmlFor="organization">School or organization <span className="text-muted-foreground">(optional)</span></Label><Input id="organization" name="organization" defaultValue={p?.organization} className="mt-1.5 h-11" /></div>
    </> : <div className="rounded-2xl border bg-card p-4 text-sm">
      <input type="hidden" name="nameEnglish" value={p!.name} /><input type="hidden" name="mobile" value={p!.mobile} /><input type="hidden" name="organization" value={p!.organization} />
      <dl className="space-y-2"><div><dt className="text-xs text-muted-foreground">Name on certificate</dt><dd className="font-semibold">{p!.name}</dd></div><div><dt className="text-xs text-muted-foreground">Mobile</dt><dd className="font-semibold">{p!.mobile}</dd></div>{p!.organization && <div><dt className="text-xs text-muted-foreground">Organization</dt><dd className="font-semibold">{p!.organization}</dd></div>}</dl>
      <button type="button" onClick={() => setEditing(true)} className="mt-3 text-sm text-primary underline-offset-4 hover:underline">Edit details</button>
    </div>}
    {message && <p role="status" className="text-sm text-destructive">{message}</p>}
    <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}{showFields ? "Complete registration" : "Confirm & register"}</Button>
    <p className="text-center text-xs text-muted-foreground">No code or password needed — you are already signed in.</p>
  </form>;
}

function GuestRegistrationForm({ eventId, groupToken }: { eventId: string; groupToken?: string }) {
  const start = useServerFn(startRegistration); const verify = useServerFn(verifyRegistrationOtp); const resend = useServerFn(resendRegistrationOtp);
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(""); const [code, setCode] = useState("");
  const [done, setDone] = useState<{ id: string; note: string } | null>(null);
  const [pending, setPending] = useState<{ registrationId: string; challengeId: string; emailHint: string; mobileHint: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [creds, setCreds] = useState({ email: "", password: "" });
  const [showPw, setShowPw] = useState(false); const [already, setAlready] = useState(false);
  const [signInMode, setSignInMode] = useState(false); const [signInEmail, setSignInEmail] = useState("");
  useEffect(() => { if (cooldown <= 0) return; const t = window.setInterval(() => setCooldown((v) => Math.max(0, v - 1)), 1000); return () => window.clearInterval(t); }, [cooldown]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? ""); const confirm = String(form.get("confirm") ?? "");
    if (password !== confirm) { setMessage("The two passwords do not match."); setBusy(false); return; }
    const email = String(form.get("email")).trim().toLowerCase();
    try {
      const r = await start({ data: { eventId, nameEnglish: String(form.get("nameEnglish")), nameLocal: "", mobile: String(form.get("mobile")).replace(/[\s()-]/g, ""), email, organization: String(form.get("organization")), ...(groupToken ? { groupToken } : {}) } });
      setAlready(!r.ok && "alreadyRegistered" in r && !!r.alreadyRegistered); setSignInEmail(email);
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

  if (done) return <div className="rounded-2xl bg-primary/10 p-6 text-center"><CheckCircle2 className="mx-auto size-10 text-success" /><h3 className="mt-3 font-semibold">You're registered</h3><p className="mt-1 font-mono text-lg font-semibold">{done.id}</p><p className="mt-2 text-sm text-muted-foreground">{done.note}</p><Button asChild className="mt-4 w-full"><a href="/auth">Sign in to My account</a></Button></div>;

  if (pending) return <div><h3 className="font-semibold">Confirm your contacts</h3><p className="mt-2 text-sm leading-6 text-muted-foreground">Enter the 4-digit code sent to your email and mobile. It expires in 10 minutes.</p><div className="mt-4 space-y-2 text-sm"><p className="flex items-center gap-2"><MailCheck className="size-4 text-primary" />{pending.emailHint}</p><p className="flex items-center gap-2"><Smartphone className="size-4 text-primary" />{pending.mobileHint}</p></div><InputOTP maxLength={4} value={code} onChange={setCode} inputMode="numeric" containerClassName="mt-6 justify-center"><InputOTPGroup>{[0, 1, 2, 3].map((i) => <InputOTPSlot key={i} index={i} className="size-12 text-lg" />)}</InputOTPGroup></InputOTP><Button type="button" size="lg" className="mt-5 w-full" disabled={busy || code.length !== 4} onClick={() => void confirm()}>{busy && <LoaderCircle className="animate-spin" />}Confirm registration</Button><Button type="button" variant="ghost" className="mt-2 w-full" disabled={busy || cooldown > 0} onClick={() => void sendAgain()}>{cooldown > 0 ? `Send again in ${cooldown}s` : "Send a new code"}</Button>{message && <p role="status" className="mt-3 rounded-2xl bg-muted p-3 text-sm">{message}</p>}</div>;

  if (signInMode) return <QuickSignIn initialEmail={signInEmail} onBack={() => setSignInMode(false)} />;

  return <form onSubmit={submit} className="space-y-4">
    <GoogleButton />
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary/5 p-3 text-sm"><span>Already have a Utsara account?</span><Button type="button" size="sm" variant="outline" onClick={() => { setSignInEmail(""); setSignInMode(true); }}>Sign in with email</Button></div>
    <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or register with a code<span className="h-px flex-1 bg-border" /></div>
    <div><Label htmlFor="nameEnglish">Full name</Label><Input id="nameEnglish" name="nameEnglish" required minLength={2} className="mt-1.5 h-11" placeholder="As it should appear on your certificate" /></div>
    <div className="grid gap-4 sm:grid-cols-2"><div><Label htmlFor="mobile">Mobile</Label><Input id="mobile" name="mobile" type="tel" required className="mt-1.5 h-11" placeholder="+91 98…" /></div><div><Label htmlFor="email">Email</Label><Input id="email" name="email" type="email" required className="mt-1.5 h-11" placeholder="you@example.com" /></div></div>
    <div><Label htmlFor="organization">School or organization</Label><Input id="organization" name="organization" className="mt-1.5 h-11" /></div>
    <div className="grid gap-4 sm:grid-cols-2">{(["password", "confirm"] as const).map((n) => <div key={n}><Label htmlFor={n}>{n === "password" ? "Create a password" : "Repeat password"}</Label><div className="relative mt-1.5"><Input id={n} name={n} type={showPw ? "text" : "password"} required minLength={6} autoComplete="new-password" className="h-11 pr-11" placeholder="At least 6 characters" /><button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground">{showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div></div>)}</div>
    {message && <div role="status" className="text-sm text-destructive"><p>{message}</p>{already && <Button type="button" size="sm" className="mt-2" onClick={() => setSignInMode(true)}>Sign in here</Button>}</div>}
    <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Send verification code</Button>
    <p className="text-center text-xs leading-5 text-muted-foreground">After you confirm the code, you go straight to My account. Fee, entry pass and paper submission are all there.</p>
  </form>;
}

/** Existing account holder: sign in right here; the form then switches to the prefilled 1-click registration. */
export function QuickSignIn({ initialEmail, onBack }: { initialEmail: string; onBack?: () => void }) {
  const [email, setEmail] = useState(initialEmail); const [password, setPassword] = useState("");
  const [show, setShow] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  async function signIn(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    const { supabase } = await import("@/integrations/supabase/client");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) setMessage("Email or password is not correct. Try again, or reset your password.");
    setBusy(false);
  }
  async function forgot() {
    if (!email.trim()) { setMessage("Enter your email first."); return; }
    const { supabase } = await import("@/integrations/supabase/client");
    await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/reset-password` });
    setMessage("A password reset link has been sent to your email.");
  }
  return <form onSubmit={signIn} className="space-y-4">
    <div><h3 className="font-semibold">Welcome back!</h3><p className="mt-1 text-sm text-muted-foreground">Sign in and your details fill in automatically — no code needed.</p></div>
    <GoogleButton />
    <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or with email<span className="h-px flex-1 bg-border" /></div>
    <div><Label htmlFor="qs-email">Email</Label><Input id="qs-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5 h-11" autoComplete="email" /></div>
    <div><Label htmlFor="qs-pw">Password</Label><div className="relative mt-1.5"><Input id="qs-pw" type={show ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 pr-11" autoComplete="current-password" /><button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground">{show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div></div>
    {message && <p role="status" className="rounded-2xl bg-muted p-3 text-sm">{message}</p>}
    <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Sign in &amp; continue</Button>
    <div className="flex flex-wrap justify-between gap-2 text-sm"><button type="button" className="text-primary underline-offset-4 hover:underline" onClick={() => void forgot()}>Forgot password?</button>{onBack && <button type="button" className="text-muted-foreground underline-offset-4 hover:underline" onClick={onBack}>New here? Register with a code</button>}</div>
  </form>;
}

/** Google sign-in that returns to this same event page; the form then shows the 1-click confirmation. */
function GoogleButton() {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  useEffect(() => {
    // Coming back from Google without being signed in: say why, then clean the address.
    const back = readAuthReturn(window.location.hash, window.location.search);
    let gone = false;
    if (back.kind !== "none") {
      if (back.kind === "signing-in") setBusy(true);
      void import("@/integrations/supabase/client").then(({ supabase }) => supabase.auth.getSession()).then(({ data }) => Boolean(data.session)).catch(() => false).then((signedIn) => {
        if (gone) return;
        setBusy(false);
        if (!signedIn) setErr(back.kind === "failed" ? back.message : friendlyAuthError("no_session", ""));
        window.history.replaceState(window.history.state, "", withoutAuthReturn(window.location.pathname, window.location.search));
      });
    }
    // Pressing Back from Google restores this page as it was left; make the button usable again.
    const restored = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener("pageshow", restored);
    return () => { gone = true; window.removeEventListener("pageshow", restored); };
  }, []);
  async function go() {
    setBusy(true); setErr("");
    let leaving = false;
    try {
      const { lovable } = await import("@/integrations/lovable");
      const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + window.location.pathname });
      if (r.error) setErr("Google sign-in could not be completed. Please try again.");
      else leaving = Boolean(r.redirected);
    } catch { setErr("Google sign-in could not be completed. Please try again."); }
    finally { if (!leaving) setBusy(false); }
  }
  return <div><Button type="button" size="lg" variant="outline" className="w-full" disabled={busy} onClick={() => void go()}>{busy ? <LoaderCircle className="animate-spin" /> : <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8.1z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>}Continue with Google</Button>{err && <p role="status" className="mt-2 text-sm text-destructive">{err}</p>}</div>;
}
