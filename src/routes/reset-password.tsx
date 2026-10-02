import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { KeyRound, LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Set a new password — CerGeMA" }, { name: "description", content: "Choose a new password for your CerGeMA staff account." }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    void supabase.auth.getSession().then(({ data: s }) => { if (s.session) setReady(true); });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const password = String(form.get("password"));
    if (password !== String(form.get("confirm"))) { setMessage("The two passwords do not match."); return; }
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setMessage(error.message);
    else { setMessage("Password updated. Taking you to the dashboard…"); setTimeout(() => void navigate({ to: "/admin" }), 1200); }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-muted/50 px-4 py-10">
      <section className="w-full max-w-md rounded-md border bg-card p-7 shadow-xl">
        <a href="/"><BrandMark /></a>
        <div className="mt-8">
          <span className="grid size-11 place-items-center rounded-md bg-primary/10 text-primary"><KeyRound /></span>
          <h1 className="mt-4 font-display text-3xl font-semibold">Set a new password</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {ready ? "Choose a password with at least 8 characters." : "Open this page from the reset link in your email. If the link expired, request a new one."}
          </p>
        </div>
        {ready ? (
          <form onSubmit={submit} className="mt-7 space-y-4">
            <div><Label htmlFor="password">New password</Label><Input id="password" name="password" type="password" minLength={8} required className="mt-1.5 h-11" /></div>
            <div><Label htmlFor="confirm">Confirm password</Label><Input id="confirm" name="confirm" type="password" minLength={8} required className="mt-1.5 h-11" /></div>
            {message && <p className="rounded-md bg-muted p-3 text-sm">{message}</p>}
            <Button className="w-full" size="lg" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}Save new password</Button>
          </form>
        ) : (
          <a href="/auth" className="mt-6 block text-center text-sm text-primary">Back to sign in</a>
        )}
      </section>
    </main>
  );
}
