import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Buildings, DeviceMobile, EnvelopeSimple, IdentificationCard, Password, SignOut, UserCircle } from "@phosphor-icons/react";
import { AccountPhoto } from "@/components/AccountPhoto";
import { PageTitle } from "@/components/PageTitle";
import { Button } from "@/components/ui/button";
import { getMyWorkspaceContact } from "@/lib/onboarding.functions";

type Role = { label: string; organization: string | null };

function Row({ icon: Icon, label, children }: { icon: typeof UserCircle; label: string; children: ReactNode }) {
  return <div className="flex items-start gap-4 px-5 py-4 sm:items-center"><Icon weight="duotone" className="mt-0.5 size-5 shrink-0 text-primary sm:mt-0"/><dt className="w-28 shrink-0 text-sm text-muted-foreground">{label}</dt><dd className="min-w-0 flex-1 break-words text-sm font-medium">{children}</dd></div>;
}

/** Who is signed in: only what Utsara already holds about them. */
export function ProfilePanel({ name, email, roles, onSignOut }: { name: string | null; email: string | null; roles: Role[]; onSignOut: () => void }) {
  const contact = useServerFn(getMyWorkspaceContact);
  const q = useQuery({ queryKey: ["my-workspace-contact"], queryFn: () => contact() });
  return <section aria-label="Profile">
    <PageTitle>My profile</PageTitle>
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
      <div className="rounded-2xl border bg-card p-6"><AccountPhoto/>
        <p className="mt-5 break-words font-display text-xl font-semibold">{name ?? email ?? "Your account"}</p>
        <p className="mt-1 text-sm text-muted-foreground">Your photo also appears on your entry passes.</p>
        <div className="mt-5 flex flex-wrap gap-2"><Button asChild size="sm" variant="outline"><Link to="/reset-password"><Password/>Set a new password</Link></Button><Button size="sm" variant="ghost" onClick={onSignOut}><SignOut/>Sign out</Button></div></div>
      <dl className="divide-y rounded-2xl border bg-card">
        {name && <Row icon={UserCircle} label="Name">{name}</Row>}
        <Row icon={EnvelopeSimple} label="Email">{email ?? "—"}</Row>
        <Row icon={DeviceMobile} label="Mobile">{q.isLoading ? <span aria-label="Loading" className="block h-4 w-32 animate-pulse rounded-full bg-muted motion-reduce:animate-none"/> : q.data?.savedMobileHint ? <span className="tabular-nums">+91 {q.data.savedMobileHint}</span> : <span className="font-normal text-muted-foreground">Not added. It is asked for when you start a workspace.</span>}</Row>
        {roles.length === 0 ? <Row icon={IdentificationCard} label="Role">Participant</Row> : roles.map((r, i) => <Row key={i} icon={r.organization ? Buildings : IdentificationCard} label={i === 0 ? "Role" : ""}>{r.label}{r.organization && <span className="block font-normal text-muted-foreground">{r.organization}</span>}</Row>)}
      </dl>
    </div>
  </section>;
}
