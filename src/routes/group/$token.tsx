import { createFileRoute, Link, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { CheckCircle2, IndianRupee, LayoutDashboard, LoaderCircle, UsersRound } from "@/components/icons";
import { MobileBar } from "@/components/MobileBar";
import { PublicHeader } from "@/components/PublicHeader";
import { QuickSignIn, RegistrationForm } from "@/components/RegistrationForm";
import { Button } from "@/components/ui/button";
import { useSessionEmail } from "@/hooks/use-session";
import { eventWhen } from "@/lib/event-dates";
import { getGroupInvite, getMyGroupInvite, joinGroup } from "@/lib/groups.functions";

const inviteQuery = (token: string) => queryOptions({ queryKey: ["group-invite", token], queryFn: () => getGroupInvite({ data: { token } }) });

export const Route = createFileRoute("/group/$token")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(inviteQuery(params.token)),
  head: ({ loaderData }) => {
    const title = loaderData ? `Join ${loaderData.groupName} — ${loaderData.eventTitle}` : "Group invitation — Utsara";
    const description = loaderData ? `You are invited to join a group for ${loaderData.eventTitle}. Register and join in one go.` : "Open your group invitation on Utsara.";
    return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description },
      { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] };
  },
  component: GroupInvitePage,
  errorComponent: InviteError,
  notFoundComponent: NotAvailable,
});

type Invite = NonNullable<Awaited<ReturnType<typeof getGroupInvite>>>;

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen pb-24"><PublicHeader /><main className="px-2"><div className="ember-glow relative isolate overflow-hidden rounded-3xl bg-night px-3 py-10 md:py-20">
    <div className="relative z-10 mx-auto max-w-lg rounded-3xl border bg-card p-6 text-card-foreground shadow-2xl sm:p-8">{children}</div></div></main><MobileBar /></div>;
}
function NotAvailable() {
  return <Shell><h1 className="font-display text-2xl font-semibold">This group link does not work</h1><p className="mt-2 text-sm text-muted-foreground">It may have been changed or the group was closed. Ask your friend for a new link.</p><Button asChild className="mt-5"><Link to="/events">Browse events</Link></Button></Shell>;
}
function InviteError({ reset }: ErrorComponentProps) {
  return <Shell><h1 className="font-display text-2xl font-semibold">The invitation could not be opened</h1><p className="mt-2 text-sm text-muted-foreground">Please check your connection and try again.</p><Button className="mt-5" onClick={reset}>Try again</Button></Shell>;
}

function GroupInvitePage() {
  const { token } = Route.useParams();
  const { data: invite } = useSuspenseQuery(inviteQuery(token));
  const email = useSessionEmail();
  if (!invite) return <NotAvailable />;
  const canJoin = !invite.closed && invite.placesLeft > 0;
  return <Shell>
    <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary"><UsersRound /></span>
    <p className="mt-4 text-sm font-semibold text-primary">You are invited to join</p>
    <h1 className="mt-1 break-words font-display text-3xl font-semibold leading-tight">{invite.groupName}</h1>
    <p className="mt-1 text-xs tabular-nums text-muted-foreground">{invite.groupCode}</p>
    <div className="mt-4 rounded-2xl bg-muted/60 p-3 text-sm"><Link to="/events/$slug" params={{ slug: invite.eventSlug }} className="break-words font-semibold hover:text-primary">{invite.eventTitle}</Link>
      <p className="mt-0.5 text-muted-foreground">{invite.organizationName}</p><p className="mt-0.5 text-muted-foreground">{eventWhen(invite.startDate, invite.endDate)}</p></div>
    <p role="status" className={`mt-3 text-sm font-medium ${canJoin ? "text-primary" : "text-destructive"}`}>{invite.closed ? "Groups are final now. New people cannot join." : invite.placesLeft === 0 ? "This group is full." : `${invite.placesLeft} ${invite.placesLeft === 1 ? "place" : "places"} left`}</p>
    <div className="mt-5 border-t pt-5">{email ? <SignedIn key={email} token={token} invite={invite} canJoin={canJoin} /> : <NewPerson token={token} invite={invite} canJoin={canJoin} signedIn={false} />}</div>
  </Shell>;
}

/** Someone without a registration in this event: the usual form, which also joins the group. */
function NewPerson({ token, invite, canJoin, signedIn }: { token: string; invite: Invite; canJoin: boolean; signedIn: boolean }) {
  if (!invite.registrationOpen) return <><p className="text-sm text-muted-foreground">Registration is closed for this event.{signedIn ? "" : " Already registered? Sign in to join this group."}</p>{!signedIn && canJoin && <div className="mt-4"><QuickSignIn initialEmail="" /></div>}</>;
  return <>
    <p className="mb-4 text-sm text-muted-foreground">{!canJoin ? "You can still register for the event without this group." : invite.isPaid ? "Register first, then pay the fee. You join the group as soon as it is paid, if a place is still free." : "Register once and you join the group too."}</p>
    <RegistrationForm eventId={invite.eventId} {...(canJoin ? { groupToken: token } : {})} />
  </>;
}

function SignedIn({ token, invite, canJoin }: { token: string; invite: Invite; canJoin: boolean }) {
  const load = useServerFn(getMyGroupInvite);
  const q = useQuery({ queryKey: ["my-group-invite", token], queryFn: () => load({ data: { token } }) });
  if (q.isPending) return <LoaderCircle className="mx-auto animate-spin text-muted-foreground" />;
  if (q.isError) return <div><p role="alert" className="text-sm text-destructive">Your registration could not be checked.</p><Button size="sm" variant="outline" className="mt-3" onClick={() => void q.refetch()}>Try again</Button></div>;
  if (!q.data.people.length) return <NewPerson token={token} invite={invite} canJoin={canJoin} signedIn />;
  return <div className="space-y-4">{q.data.people.map((p) => <JoinCard key={p.participantId} token={token} person={p} invite={invite} canJoin={canJoin} />)}</div>;
}

type Person = Awaited<ReturnType<typeof getMyGroupInvite>>["people"][number];
function JoinCard({ token, person: p, invite, canJoin }: { token: string; person: Person; invite: Invite; canJoin: boolean }) {
  const join = useServerFn(joinGroup); const qc = useQueryClient();
  const [waiting, setWaiting] = useState(p.waiting);
  const run = useMutation({
    mutationFn: () => join({ data: { participantId: p.participantId, token } }),
    onSuccess: async (r) => {
      if (!r.ok && r.status === "fee") setWaiting(true);
      await Promise.all([["my-group-invite", token], ["group-invite", token], ["my-account"]].map((queryKey) => qc.invalidateQueries({ queryKey })));
    },
  });
  const who = <p className="text-sm"><span className="font-semibold">{p.name}</span> <span className="text-xs tabular-nums text-muted-foreground">{p.registrationId}</span></p>;
  const account = <Button asChild className="w-full" variant="outline"><Link to="/dashboard" hash="upcoming"><LayoutDashboard />Open My account</Link></Button>;
  if (p.inThisGroup) return <div className="space-y-3">{who}<p className="flex items-center gap-2 rounded-2xl bg-success/10 p-3 text-sm font-semibold text-success"><CheckCircle2 className="size-5 shrink-0" />You are in this group.</p>{account}</div>;
  if (waiting && p.feePending) return <div className="space-y-3">{who}<p className="text-sm text-muted-foreground">You join "{invite.groupName}" as soon as the fee is paid, if a place is still free.</p>
    <Button asChild size="lg" className="w-full"><Link to="/pay/$registrationId" params={{ registrationId: p.registrationId }}><IndianRupee />Pay fee</Link></Button>{account}</div>;
  const problem = run.data && !run.data.ok && run.data.status !== "fee" ? run.data.message : run.isError ? "Something went wrong. Please try again." : "";
  const stuck = !!p.otherGroup && !p.canSwitch;
  return <div className="space-y-3">{who}
    {p.otherGroup && <p className="break-words text-sm text-muted-foreground">{stuck ? `You are already in "${p.otherGroup}". The organizer does not allow changing groups.` : `You are in "${p.otherGroup}" now. Joining here takes you out of it.`}</p>}
    {p.feePending && <p className="text-sm text-muted-foreground">Your fee is not paid yet. You can join after paying it.</p>}
    {canJoin && !stuck && <Button size="lg" className="w-full" disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? <LoaderCircle className="animate-spin" /> : <UsersRound />}{p.otherGroup ? "Switch to this group" : p.feePending ? "Continue to fee" : "Join group"}</Button>}
    {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
    {(!canJoin || stuck) && account}
  </div>;
}
