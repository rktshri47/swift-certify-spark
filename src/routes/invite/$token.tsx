import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, LoaderCircle, MailX, UsersRound } from "@/components/icons";
import { PublicHeader } from "@/components/PublicHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useSessionEmail } from "@/hooks/use-session";
import { acceptInvitation, acceptInvitationNewUser, getInvitation } from "@/lib/team.functions";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({ meta: [
    { title: "Team invitation | CerGeMA" },
    { name: "description", content: "Accept your invitation to join an event team on CerGeMA." },
    { property: "og:title", content: "You're invited to an event team on CerGeMA" },
    { property: "og:description", content: "Accept your invitation to help run events on CerGeMA." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const fetchInvite = useServerFn(getInvitation); const accept = useServerFn(acceptInvitation); const acceptNew = useServerFn(acceptInvitationNewUser);
  const q = useQuery({ queryKey: ["invite", token], queryFn: () => fetchInvite({ data: { token } }), retry: false });
  const sessionEmail = useSessionEmail();
  const [password, setPassword] = useState(""); const [mobile, setMobile] = useState(""); const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");

  const inv = q.data;
  const ok = inv?.found && inv.state === "pending";
  const signedInAsInvitee = ok && sessionEmail?.toLowerCase() === inv.email;

  async function done() { void navigate({ to: "/admin" }); }

  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!ok) return; setBusy(true); setMsg("");
    try {
      if (signedInAsInvitee) {
        const r = await accept({ data: { token, mobile } }); if (!r.ok) { setMsg(r.message); return; } return done();
      }
      if (sessionEmail) await supabase.auth.signOut();
      if (inv.hasAccount) {
        const { error } = await supabase.auth.signInWithPassword({ email: inv.email, password });
        if (error) { setMsg("Wrong password. Use “Forgot password” on the sign-in page if needed."); return; }
        const r = await accept({ data: { token, mobile } }); if (!r.ok) { setMsg(r.message); return; } return done();
      }
      const r = await acceptNew({ data: { token, mobile, password } }); if (!r.ok) { setMsg(r.message); return; }
      const { error } = await supabase.auth.signInWithPassword({ email: r.email, password });
      if (error) { setMsg("Account created. Please sign in."); return; }
      return done();
    } catch (err) { setMsg(err instanceof Error ? err.message : "Something went wrong."); } finally { setBusy(false); }
  }

  return <div className="min-h-screen pb-20"><PublicHeader />
    <main className="px-2"><div className="ember-glow relative isolate overflow-hidden rounded-3xl bg-night px-3 py-14 md:py-24"><div className="relative z-10 mx-auto max-w-md text-foreground">
      {q.isLoading ? <LoaderCircle className="mx-auto size-7 animate-spin text-primary" /> : !ok ? <div className="rounded-2xl border bg-card p-7 text-center"><MailX className="mx-auto size-10 text-destructive" /><h1 className="mt-4 font-display text-2xl font-semibold">{inv?.found && inv.state === "accepted" ? "Invitation already accepted" : "This invitation is not valid"}</h1><p className="mt-2 text-sm text-muted-foreground">{inv?.found && inv.state === "accepted" ? "Sign in to open your team workspace." : "It may have expired or been cancelled. Ask your organizer to send a new one."}</p><Button asChild className="mt-5"><Link to="/auth">Sign in</Link></Button></div>
      : <form onSubmit={submit} className="rounded-3xl border bg-card p-7 shadow-2xl">
        <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary"><UsersRound /></span>
        <h1 className="mt-4 font-display text-2xl font-semibold">Join {inv.orgName}</h1>
        <p className="mt-2 text-sm text-muted-foreground">You are invited as <b className="text-foreground">{inv.roleLabel}</b>.</p>
        <p className="mt-4 rounded-md bg-muted px-3 py-2 text-sm">{inv.email}</p>
        <div className="mt-4 space-y-4">
          {!signedInAsInvitee && <div><Label htmlFor="pw">{inv.hasAccount ? "Your CerGeMA password" : "Create a password"}</Label><div className="relative mt-1.5"><Input id="pw" type={show ? "text" : "password"} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 pr-11" /><button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-3 text-muted-foreground">{show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button></div>{!inv.hasAccount && <p className="mt-1 text-xs text-muted-foreground">At least 6 characters.</p>}</div>}
          <div><Label htmlFor="mob">Mobile number</Label><Input id="mob" type="tel" inputMode="tel" required placeholder="9876543210" value={mobile} onChange={(e) => setMobile(e.target.value)} className="mt-1.5 h-11" /></div>
        </div>
        {signedInAsInvitee && <p className="mt-3 flex items-center gap-1.5 text-sm text-primary"><CheckCircle2 className="size-4" />You are signed in.</p>}
        <Button className="mt-6 w-full" size="lg" disabled={busy}>{busy && <LoaderCircle className="animate-spin" />}{signedInAsInvitee ? "Accept & join team" : inv.hasAccount ? "Sign in & join team" : "Create account & join team"}</Button>
        {msg && <p role="alert" className="mt-3 text-sm text-destructive">{msg}</p>}
      </form>}
    </div></div></main></div>;
}
