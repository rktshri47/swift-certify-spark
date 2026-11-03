import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LoaderCircle, LockKeyhole, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/PasswordInput";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Sign in — CerGeMA" }, { name: "description", content: "Sign in to see your CerGeMA events, entry passes and certificates." }, { property: "og:title", content: "Sign in — CerGeMA" }, { property: "og:description", content: "Your events, entry passes and certificates." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AuthPage,
});

type Mode = "login" | "signup" | "forgot";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("login");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    // Email confirmation links land here with the session in the URL; once it is read, go to the dashboard.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) void navigate({ to: "/dashboard", replace: true });
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) void navigate({ to: "/dashboard", replace: true });
      else if (window.location.search || window.location.hash) window.history.replaceState(null, "", "/auth");
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const password = String(form.get("password") ?? "");
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message === "Invalid login credentials" ? "Email or password is not correct." : error.message);
      else void navigate({ to: "/dashboard" });
    } else if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth` } });
      if (error) setMessage(error.message);
      else if (data.user && (data.user.identities?.length ?? 0) === 0) { setMode("login"); setMessage("This email is already registered. Please sign in with your password."); }
      else setMessage("Check your email and click the link to confirm your account.");
    } else {
      await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
      setMessage("If an account uses this email, a password reset link has been sent. Check your inbox.");
    }
    setBusy(false);
  }

  async function google() {
    setBusy(true); setMessage("");
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: `${window.location.origin}/auth` });
    if (r.error) { setMessage("Google sign-in could not be completed. Please try again."); setBusy(false); return; }
    if (r.redirected) return;
    void navigate({ to: "/dashboard" });
  }

  const switchTo = (m: Mode) => { setMode(m); setMessage(""); };
  const title = mode === "login" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password";

  return (
    <main className="grid min-h-screen place-items-center bg-muted/50 px-4 py-10">
      <section className="relative w-full max-w-md rounded-md border bg-card p-7 shadow-xl">
        <Link to="/" aria-label="Close and go back to the home page" className="absolute right-3 top-3 grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"><X className="size-5" /></Link>
        <a href="/"><BrandMark /></a>
        <div className="mt-8">
          <span className="grid size-11 place-items-center rounded-md bg-primary/10 text-primary"><LockKeyhole /></span>
          <h1 className="mt-4 font-display text-3xl font-semibold">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {mode === "forgot" ? "Enter your email and we'll send you a reset link." : "Participants see their events and certificates; organizers also get the staff workspace."}
          </p>
        </div>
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
          {message && <p className="rounded-md bg-muted p-3 text-sm">{message}</p>}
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
      </section>
    </main>
  );
}
