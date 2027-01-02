import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, LoaderCircle, X } from "@/components/icons";
import { HeroDemo } from "@/components/HeroDemo";
import { friendlyAuthError, readAuthReturn } from "@/lib/auth-return";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { STAGE } from "@/components/PageHero";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/PasswordInput";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Sign in — Utsara" }, { name: "description", content: "Sign in to see your Utsara events, entry passes and certificates." }, { property: "og:title", content: "Sign in — Utsara" }, { property: "og:description", content: "Your events, entry passes and certificates." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AuthPage,
});

type Mode = "login" | "signup" | "forgot";

// Runs before the first paint, so someone coming back from Google sees "Signing you in" and never the empty form.
const RETURNING = `try{if(/access_token=/.test(location.hash)||/[?&](code|token_hash)=/.test(location.search))document.documentElement.classList.add("auth-return")}catch(e){}`;

function takeAfterAuth(): string | null {
  try {
    const next = sessionStorage.getItem("utsara_after_auth");
    sessionStorage.removeItem("utsara_after_auth");
    return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/auth") ? next : null;
  } catch { return null; }
}

function AuthPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const [failed, setFailed] = useState("");
  const entered = useRef(false);
  const enter = useCallback(() => {
    if (entered.current) return;
    entered.current = true;
    const next = takeAfterAuth();
    if (next) router.history.replace(next);
    else void navigate({ to: "/dashboard", replace: true });
  }, [navigate, router]);

  useEffect(() => {
    // Google and email confirmation links land here with the session, or an error, in the URL. Read it before it is cleared.
    const back = readAuthReturn(window.location.hash, window.location.search);
    const showForm = () => document.documentElement.classList.remove("auth-return");
    const { data } = supabase.auth.onAuthStateChange((event, session) => { if (event === "SIGNED_IN" && session) enter(); });
    void supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) { enter(); return; }
      if (back.kind === "failed") setFailed(back.message);
      else if (back.kind === "signing-in") setFailed(friendlyAuthError("no_session", ""));
      showForm();
      if (window.location.search || window.location.hash) window.history.replaceState(null, "", "/auth");
    }).catch(() => { setFailed(friendlyAuthError("no_session", "")); showForm(); });
    // Pressing Back from Google restores this page as it was left; make the buttons usable again.
    const restored = (e: PageTransitionEvent) => { if (e.persisted) setBusy(false); };
    window.addEventListener("pageshow", restored);
    return () => { data.subscription.unsubscribe(); window.removeEventListener("pageshow", restored); showForm(); };
  }, [enter]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage(""); setFailed("");
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setFailed(error.message === "Invalid login credentials" ? "Email or password is not correct." : error.message);
      else enter();
    } else if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth` } });
      if (error) setFailed(error.message);
      else if (data.user && (data.user.identities?.length ?? 0) === 0) { setMode("login"); setMessage("This email is already registered. Please sign in with your password."); }
      else setMessage("Check your email and click the link to confirm your account.");
    } else {
      await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
      setMessage("If an account uses this email, a password reset link has been sent. Check your inbox.");
    }
    setBusy(false);
  }

  async function google() {
    setBusy(true); setMessage(""); setFailed("");
    // The button stays busy only while the browser is really leaving for Google.
    let leaving = false;
    try {
      const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/auth` });
      if (r.error) { setFailed("Google sign-in could not be completed. Please try again."); return; }
      leaving = Boolean(r.redirected);
      if (!leaving) enter();
    } catch { setFailed("Google sign-in could not be completed. Please try again."); }
    finally { if (!leaving) setBusy(false); }
  }

  const switchTo = (m: Mode) => { setMode(m); setMessage(""); setFailed(""); };
  const title = mode === "login" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password";

  return (
    <main className={STAGE}>
      <script dangerouslySetInnerHTML={{ __html: RETURNING }} />
      <section className="blur-block relative z-10 grid w-full max-w-md overflow-hidden rounded-3xl border border-night-foreground/12 bg-card text-card-foreground shadow-2xl lg:max-w-6xl lg:grid-cols-[1.1fr_1fr]">
        <aside className="hidden flex-col justify-between gap-10 border-r border-night-foreground/12 bg-night p-10 text-night-foreground lg:flex xl:p-12">
          <h2 className="font-display text-4xl font-semibold leading-[1.06] xl:text-5xl">Smart events. Instant <em className="not-italic text-primary">certificates.</em></h2>
          <HeroDemo />
        </aside>
        <div className="relative flex min-h-[38rem] flex-col justify-center p-7 sm:p-10 xl:px-14">
        <Link to="/" aria-label="Close and go back to the home page" className="absolute right-4 top-4 grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><X className="size-5" /></Link>
        <a href="/" className="self-start"><BrandMark /></a>
        <div role="status" className="auth-wait flex-1 place-content-center place-items-center gap-4 py-20 text-center"><LoaderCircle className="size-8 animate-spin text-primary" /><p className="font-display text-xl font-semibold">Signing you in…</p></div>
        <div className="auth-form">
        <div className="mt-9">
          <h1 className="font-display text-3xl font-semibold sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {mode === "forgot" ? "Enter your email and we'll send you a reset link." : "Participants see their events and certificates; organizers also get the staff workspace."}
          </p>
        </div>
        {failed && <p role="alert" className="mt-5 flex gap-2.5 rounded-xl border border-destructive/25 bg-destructive/8 p-3 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />{failed}</p>}
        {mode !== "forgot" && (
          <>
            <Button type="button" variant="outline" size="lg" className="mt-7 w-full" disabled={busy} onClick={google}>
              <svg viewBox="0 0 24 24" className="size-5" aria-hidden><path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.1a11 11 0 0 0 0 9.9l3.7-2.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>
              Continue with Google
            </Button>
            <div className="mt-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or use email<span className="h-px flex-1 bg-border" /></div>
          </>
        )}
        <form method="post" action="/auth" onSubmit={submit} className="mt-5 space-y-4">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" required className="mt-1.5 h-11" />
          </div>
          {mode !== "forgot" && (
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                {mode === "login" && (
                  <button type="button" className="text-xs text-primary" onClick={() => switchTo("forgot")}>Forgot password?</button>
                )}
              </div>
              <PasswordInput id="password" name="password" minLength={6} required autoComplete={mode === "signup" ? "new-password" : "current-password"} className="mt-1.5 h-11" />
              {mode === "signup" && <p className="mt-1 text-xs text-muted-foreground">At least 6 characters. Use the same password when you sign in.</p>}
            </div>
          )}
          {message && <p role="status" className="rounded-xl bg-muted p-3 text-sm">{message}</p>}
          <Button className="w-full" size="lg" disabled={busy}>
            {busy && <LoaderCircle className="animate-spin" />}
            {mode === "login" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
          </Button>
        </form>
        {mode === "forgot" ? (
          <button className="mt-5 w-full text-sm text-primary" onClick={() => switchTo("login")}>Back to sign in</button>
        ) : (
          <button className="mt-5 w-full text-sm text-primary" onClick={() => switchTo(mode === "login" ? "signup" : "login")}>
            {mode === "login" ? "New here? Create an account" : "Already registered? Sign in"}
          </button>
        )}
        </div>
        </div>
      </section>
    </main>
  );
}
