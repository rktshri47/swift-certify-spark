import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { MailCheck, Send, Search, UserCheck, UserRoundX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RosterImport } from "@/components/RosterImport";
import { StaffEventSelect } from "@/components/StaffEventSelect";
import { getStaffEvents, getStaffRoster, resendCertificateReady } from "@/lib/staff-data.functions";

export const Route=createFileRoute("/_authenticated/admin/roster")({
  head:()=>({meta:[{title:"Event roster | CerGeMA"},{name:"description",content:"Search the live participant roster for an assigned event."},{property:"og:title",content:"CerGeMA Event Roster"},{property:"og:description",content:"Live participant roster for assigned events."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"}]}),
  component:Roster,
});

function Roster(){
  const eventsQuery=useQuery({queryKey:["staff-events"],queryFn:()=>getStaffEvents()});
  const events=eventsQuery.data??[];
  const[selectedEventId,setSelectedEventId]=useState("");
  const[search,setSearch]=useState("");const resend=useServerFn(resendCertificateReady);const[note,setNote]=useState("");
  async function resendOne(id:string){setNote("Sending…");try{const r=await resend({data:{participantId:id,origin:window.location.origin}});setNote(r.ok?"Certificate-ready email sent.":r.message);void rosterQuery.refetch()}catch{setNote("Could not send.")}}
  useEffect(()=>{if(!selectedEventId&&events[0])setSelectedEventId(events[0].id)},[events,selectedEventId]);
  const rosterQuery=useQuery({queryKey:["staff-roster",selectedEventId],queryFn:()=>getStaffRoster({data:{eventId:selectedEventId}}),enabled:Boolean(selectedEventId)});
  const eventsCompleted=Boolean(events.find(e=>e.id===selectedEventId)?.completed);
  const filtered=useMemo(()=>{const term=search.trim().toLocaleLowerCase();return(rosterQuery.data??[]).filter((participant)=>!term||participant.name.toLocaleLowerCase().includes(term)||participant.localName?.toLocaleLowerCase().includes(term)||participant.certificateId.toLocaleLowerCase().includes(term))},[rosterQuery.data,search]);
  return <main className="p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-primary">Participants</p><div className="mt-1 flex flex-col justify-between gap-5 lg:flex-row lg:items-end"><div><h1 className="font-display text-4xl font-semibold">Event roster</h1><p className="mt-2 text-sm text-muted-foreground">Live registrations for the selected event.</p></div>{events.length>0&&<div className="flex flex-wrap items-center gap-2">{selectedEventId&&<RosterImport eventId={selectedEventId} onDone={()=>void rosterQuery.refetch()}/>}<StaffEventSelect events={events} value={selectedEventId} onValueChange={setSelectedEventId}/></div>}</div><div className="relative mt-7 max-w-lg"><Search className="absolute left-3 top-3 size-4 text-muted-foreground"/><Input className="h-10 pl-10" placeholder="Search by name or Registration ID" value={search} onChange={(event)=>setSearch(event.target.value)}/></div>{note&&<p role="status" className="mt-3 text-sm text-muted-foreground">{note}</p>}{eventsQuery.isLoading||rosterQuery.isLoading?<p className="mt-8 text-sm text-muted-foreground">Loading roster…</p>:rosterQuery.isError?<p role="alert" className="mt-8 text-sm text-destructive">The live roster could not be loaded.</p>:events.length===0?<p className="mt-8 text-sm text-muted-foreground">No assigned events are available.</p>:<div className="mt-5 overflow-hidden rounded-md border bg-card"><div className="grid grid-cols-[1fr_auto] gap-4 border-b p-4 text-xs uppercase text-muted-foreground"><span>Participant · Registration ID</span><span>Status</span></div>{filtered.length===0?<div className="grid place-items-center gap-2 px-4 py-12 text-center"><UserRoundX className="size-7 text-muted-foreground"/><p className="text-sm text-muted-foreground">No matching participants.</p></div>:filtered.map((participant)=><div key={participant.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b p-4 last:border-b-0"><div className="min-w-0"><p className="truncate font-semibold">{participant.name}{participant.localName&&<span lang="hi" className="font-normal text-muted-foreground"> · {participant.localName}</span>}</p><p className="mt-1 truncate font-mono text-xs text-muted-foreground">{participant.certificateId}</p></div><div className="flex flex-wrap items-center justify-end gap-2">{participant.checkedIn&&(participant.readyNotified?<span className="flex items-center gap-1 text-xs text-muted-foreground"><MailCheck className="size-3"/>Ready email sent</span>:null)}{participant.checkedIn&&eventsCompleted&&<Button size="sm" variant="ghost" onClick={()=>void resendOne(participant.id)}><Send/>{participant.readyNotified?"Resend":"Send"} ready email</Button>}{participant.checkedIn?<span className="flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold text-primary"><UserCheck className="size-3"/>Checked in</span>:<span className="rounded-md border px-2 py-1 text-xs font-semibold text-muted-foreground">Registered</span>}</div></div>)}</div>}</main>
}