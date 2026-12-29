import { PageTitle } from "@/components/PageTitle";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Award, Check, ChevronDown, FileCheck2, Copy, Info, Mail, MailCheck, MessageCircle, MoreVertical, Pencil, Send, Search, Ticket, UserCheck, UserRoundX, Video } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { RosterCommunication } from "@/components/RosterCommunication";
import { RosterImport } from "@/components/RosterImport";
import { PaperInviteItems } from "@/components/PaperInvite";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AddAttendee } from "@/components/AddAttendee";
import { EditAttendee } from "@/components/EditAttendee";
import { PrintSelected } from "@/components/PrintSelected";
import { roleLabel } from "@/lib/participant-roles";
import { feeBadge, matchesFeeFilter, FEE_FILTERS, type FeeFilter } from "@/lib/roster-fee";
import { QuotaNote } from "@/components/QuotaNote";
import { StaffEventSelect } from "@/components/StaffEventSelect";
import { isOnlineEvent } from "@/lib/online-join";
import { manualCheckIn, undoOnlineAttendance, markAllAttended, sendFeeReminders, completeEventAndNotify, getStaffEvents, getStaffRoster, resendCertificateReady } from "@/lib/staff-data.functions";

type FeePerson = { paymentStatus: string | null | undefined; paymentMode?: string | null; amountPaid?: number | null; feeDue?: number | null };

function FeeChip({ p }: { p: FeePerson }) {
  const badge = feeBadge(p);
  if (!badge) return null;
  const tone = badge.tone === "paid" ? "bg-success/10 text-success" : badge.tone === "waived" ? "bg-accent text-accent-foreground" : "bg-destructive/10 text-destructive";
  return <span className={`flex items-center gap-1 rounded-sm px-1.5 py-0.5 font-sans text-[10px] font-semibold ${tone}`}>{badge.tone === "paid" && <Check className="size-3" />}{badge.label}</span>;
}

const FEE_LABEL:Record<FeeFilter,string>={all:"All",paid:"Paid",pending:"Fee pending",exempt:"Complimentary"};
export function RosterPanel({eventId,embedded=false,initialFee="all"}:{eventId?:string|undefined;embedded?:boolean;initialFee?:FeeFilter}){
  const[editingId,setEditingId]=useState<string | null>(null);
  const[detailsId,setDetailsId]=useState<string | null>(null);
  const[fee,setFee]=useState<FeeFilter>(initialFee);useEffect(()=>setFee(initialFee),[initialFee]);
  const eventsQuery=useQuery({queryKey:["staff-events"],queryFn:()=>getStaffEvents()});
  const events=eventsQuery.data??[];
  const[selectedEventId,setSelectedEventId]=useState(eventId??"");useEffect(()=>{if(eventId)setSelectedEventId(eventId)},[eventId]);
  const[sendingIds,setSendingIds]=useState<string[]>([]);const[search,setSearch]=useState("");const resend=useServerFn(resendCertificateReady);const checkIn=useServerFn(manualCheckIn);const undoOnline=useServerFn(undoOnlineAttendance);const markAll=useServerFn(markAllAttended);const remind=useServerFn(sendFeeReminders);const[note,setNote]=useState("");const notifyAll=useServerFn(completeEventAndNotify);const[bulkBusy,setBulkBusy]=useState(false);const[picked,setPicked]=useState<string[]>([]);const toggle=(id:string)=>setPicked(p=>p.includes(id)?p.filter(x=>x!==id):[...p,id]);useEffect(()=>{setPicked([]);setEditingId(null);setDetailsId(null)},[selectedEventId]);
  async function sendAll(){if(!window.confirm(`Email the certificate download link to ${pending} eligible participants who have not received this email yet?${eventsCompleted ? "" : " This will also mark the event completed."}`))return;setBulkBusy(true);setNote("Emailing certificate download links…");try{const r=await notifyAll({data:{eventId:selectedEventId,origin:window.location.origin}});setNote(r.ok?`Certificate download link emailed to ${r.sent} participants.${r.failed?` ${r.failed} could not be sent.`:""}${r.sent===0&&!r.failed?" All eligible participants have already received this email.":""}`:r.message);void rosterQuery.refetch();void eventsQuery.refetch()}catch{setNote("Could not send. Please try again.")}finally{setBulkBusy(false)}}
  async function doRemind(){if(!window.confirm(`Email a fee reminder to the ${unpaid} attendee${unpaid===1?"":"s"} whose fee is unpaid? People who have paid or whose fee is waived will not get it.`))return;setBulkBusy(true);try{const r=await remind({data:{eventId:selectedEventId,origin:window.location.origin}});setNote(r.message)}catch{setNote("Could not send fee reminders.")}finally{setBulkBusy(false)}}
  async function doMarkAll(){if(!window.confirm(`Mark all ${notIn} attendees who are not checked in yet as attended? Anyone who registers later can be marked again with this same button.`))return;setBulkBusy(true);try{const r=await markAll({data:{eventId:selectedEventId}});setNote(r.message);void rosterQuery.refetch()}catch{setNote("Could not mark attendance.")}finally{setBulkBusy(false)}}
  async function doUndoOnline(id:string,name:string){if(!window.confirm(`Remove the online attendance of ${name}? Their certificate will not open until they are marked present again.`))return;try{const r=await undoOnline({data:{participantId:id}});setNote(r.message);void rosterQuery.refetch()}catch{setNote("Could not remove attendance.")}}
  async function doCheckIn(id:string,name:string,online=false){if(!window.confirm(online?`Mark ${name} present online?`:`Check in ${name} now?`))return;try{const r=await checkIn({data:{participantId:id,online}});setNote(r.message);void rosterQuery.refetch()}catch{setNote("Could not check in.")}}
  const passWa=(p:{name:string;mobile:string;certificateId:string})=>{const d=p.mobile.replace(/\D/g,"").replace(/^0+/,"");const to=d.length===10?`91${d}`:d;const msg=`नमस्ते ${p.name}, "${eventTitle}" के लिए आपका एंट्री-पास:\n${window.location.origin}/pass/${p.certificateId}\nगेट पर यह पास (QR) दिखाएँ।`;return `https://wa.me/${to}?text=${encodeURIComponent(msg)}`};
  async function resendOne(id:string,name:string,alreadySent:boolean){if(sendingIds.includes(id))return;if(alreadySent&&!window.confirm(`Email the certificate download link to ${name} again? They may have already downloaded it.`))return;setSendingIds(ids=>[...ids,id]);try{const r=await resend({data:{participantId:id,origin:window.location.origin}});if(r.ok)toast.success(`Certificate link emailed to ${name}.`);else toast.error(r.message);void rosterQuery.refetch()}catch{toast.error("Could not send the email. Please try again.")}finally{setSendingIds(ids=>ids.filter(value=>value!==id))}}
  const eventTitle=events.find(e=>e.id===selectedEventId)?.title??"";const eventType=events.find(e=>e.id===selectedEventId)?.eventType;const draft=events.find(e=>e.id===selectedEventId)?.published===false;
  const waLink=(p:{name:string;mobile:string;certificateId:string})=>{const d=p.mobile.replace(/\D/g,"").replace(/^0+/,"");const to=d.length===10?`91${d}`:d;const msg=`नमस्ते ${p.name}, "${eventTitle}" ${eventsCompleted ? "का आपका प्रमाणपत्र तैयार है।" : "के प्रमाणपत्र का डाउनलोड लिंक नीचे है। उपलब्ध होने पर यहाँ से डाउनलोड करें।"}\nRegistration ID: ${p.certificateId}\nयहाँ से डाउनलोड करें: ${window.location.origin}/download?id=${p.certificateId}`;return `https://wa.me/${to}?text=${encodeURIComponent(msg)}`};
  const payWaLink=(p:{name:string;mobile:string;certificateId:string})=>{const d=p.mobile.replace(/\D/g,"").replace(/^0+/,"");const to=d.length===10?`91${d}`:d;const msg=`नमस्ते ${p.name}, "${eventTitle}" के लिए आपकी फीस बाकी है। फीस जमा करने का लिंक:\n${window.location.origin}/pay/${encodeURIComponent(p.certificateId)}`;return `https://wa.me/${to}?text=${encodeURIComponent(msg)}`};
  async function copyNotice(){const msg=`"${eventTitle}" के सभी प्रतिभागियों के प्रमाणपत्र तैयार हैं।\nअपना प्रमाणपत्र यहाँ से डाउनलोड करें: ${window.location.origin}/download\nअपना पंजीकृत ईमेल या Registration ID डालें — आपके ईमेल और मोबाइल पर एक कोड आएगा।`;try{await navigator.clipboard.writeText(msg);setNote("Group message copied. Paste it in your event WhatsApp group.")}catch{setNote("Could not copy. Please try again.")}}
  useEffect(()=>{if(!selectedEventId&&events[0])setSelectedEventId(events[0].id)},[events,selectedEventId]);
  const rosterQuery=useQuery({queryKey:["staff-roster",selectedEventId],queryFn:()=>getStaffRoster({data:{eventId:selectedEventId}}),enabled:Boolean(selectedEventId)});
  const pending=(rosterQuery.data??[]).filter(p=>Boolean(p.email)&&p.checkedIn&&!p.readyNotified&&p.certificateEnabled&&p.paymentStatus!=="pending").length;
  const notIn=(rosterQuery.data??[]).filter(p=>!p.checkedIn).length;
  const unpaid=(rosterQuery.data??[]).filter(p=>p.paymentStatus==="pending"&&Number(p.feeDue??0)>0).length;
  const eventsCompleted=Boolean(events.find(e=>e.id===selectedEventId)?.completed);
  const filtered=useMemo(()=>{const term=search.trim().toLocaleLowerCase();return(rosterQuery.data??[]).filter((participant)=>matchesFeeFilter(participant,fee)).filter((participant)=>!term||participant.name.toLocaleLowerCase().includes(term)||participant.localName?.toLocaleLowerCase().includes(term)||participant.certificateId.toLocaleLowerCase().includes(term)||participant.email.toLocaleLowerCase().includes(term)||participant.mobile.replace(/\D/g,"").includes(term.replace(/\D/g,"")||"\u0000"))},[rosterQuery.data,search,fee]);
  const editingPerson=(rosterQuery.data??[]).find(p=>p.id===editingId);
  const detailsPerson=(rosterQuery.data??[]).find(p=>p.id===detailsId);
  return <div className={embedded?"":"p-4 pb-24 md:p-8"}>{!embedded&&<><PageTitle eyebrow="Participants">Event roster</PageTitle><p className="mt-2 text-sm text-muted-foreground">Live registrations for the selected event.</p></>}{events.length>0&&<>{!embedded&&<div className="mt-5"><StaffEventSelect events={events} value={selectedEventId} onValueChange={setSelectedEventId}/></div>}<div className="mt-4 flex flex-wrap items-center gap-2">{selectedEventId&&<><AddAttendee eventId={selectedEventId} draft={draft} onDone={()=>void rosterQuery.refetch()}/><RosterImport eventId={selectedEventId} onDone={()=>void rosterQuery.refetch()}/>{pending>0&&<Button size="sm" disabled={bulkBusy} onClick={()=>void sendAll()}><Send/>Email certificates ({pending})</Button>}<DropdownMenu><DropdownMenuTrigger asChild><Button size="sm" variant="outline">Actions<ChevronDown/></Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="w-64"><DropdownMenuItem disabled={bulkBusy||!notIn} onSelect={()=>void doMarkAll()}><UserCheck/>Mark all attended{notIn?` (${notIn})`:""}</DropdownMenuItem>{unpaid>0&&<DropdownMenuItem disabled={bulkBusy} onSelect={()=>void doRemind()}><Mail/>Send fee reminder ({unpaid})</DropdownMenuItem>}<DropdownMenuItem onSelect={()=>void copyNotice()}><Copy/>Copy certificate notice</DropdownMenuItem><PaperInviteItems eventId={selectedEventId}/></DropdownMenuContent></DropdownMenu>{picked.length>0&&<PrintSelected eventId={selectedEventId} ids={picked} onDone={(n)=>{setNote(n);setPicked([]);void rosterQuery.refetch()}}/>}</>}</div>{selectedEventId&&<div className="mt-3"><QuotaNote eventId={selectedEventId} willUse={pending}/></div>}</>}{(rosterQuery.data??[]).some(p=>p.paymentStatus==="paid"||p.paymentStatus==="pending"||p.paymentStatus==="exempt")&&<div role="group" aria-label="Filter by fee" className="mt-5 flex flex-wrap gap-2">{FEE_FILTERS.map(f=>{const n=(rosterQuery.data??[]).filter(p=>matchesFeeFilter(p,f)).length;return <button key={f} type="button" aria-pressed={fee===f} onClick={()=>setFee(f)} className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${fee===f?"border-primary bg-primary text-primary-foreground":"bg-card text-muted-foreground hover:text-foreground"}`}>{FEE_LABEL[f]} ({n})</button>})}</div>}<div className="relative mt-3 max-w-lg"><Search className="absolute left-3 top-3 size-4 text-muted-foreground"/><Input className="h-10 pl-10" placeholder="Search by name, mobile, email or Registration ID" value={search} onChange={(event)=>setSearch(event.target.value)}/></div>{note&&<p role="status" className="mt-3 text-sm text-muted-foreground">{note}</p>}{eventsQuery.isLoading||rosterQuery.isLoading?<p className="mt-8 text-sm text-muted-foreground">Loading roster…</p>:rosterQuery.isError?<p role="alert" className="mt-8 text-sm text-destructive">The live roster could not be loaded.</p>:events.length===0?<p className="mt-8 text-sm text-muted-foreground">No assigned events are available.</p>:<div className="mt-5 overflow-hidden rounded-2xl border bg-card"><div className="hidden grid-cols-[1fr_auto] gap-4 border-b p-4 text-xs sm:grid uppercase text-muted-foreground"><span>Participant · Registration ID</span><span>Actions</span></div>{filtered.length===0?<div className="grid place-items-center gap-2 px-4 py-12 text-center"><UserRoundX className="size-7 text-muted-foreground"/><p className="text-sm text-muted-foreground">No matching participants.</p></div>:filtered.map((participant)=><div key={participant.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 border-b p-4 last:border-b-0 sm:gap-4"><div className="flex min-w-0 items-start gap-3"><input type="checkbox" className="mt-1.5" aria-label={`Select ${participant.name} for printing`} checked={picked.includes(participant.id)} disabled={!participant.certificateEnabled||participant.paymentStatus==="pending"} onChange={()=>toggle(participant.id)}/><div className="min-w-0"><p className="flex flex-wrap items-center gap-1.5 break-words font-semibold">{participant.name}{participant.localName&&<span className="font-normal text-muted-foreground"> · {participant.localName}</span>}{participant.certificateIssued&&<span title="Certificate issued" aria-label="Certificate issued" className="inline-grid size-6 place-items-center rounded-full bg-primary/10 text-primary"><Award className="size-3.5"/></span>}{participant.certificateDownloaded&&<span title="Downloaded by participant" aria-label="Downloaded by participant" className="inline-grid size-6 place-items-center rounded-full bg-accent text-accent-foreground"><FileCheck2 className="size-3.5"/></span>}</p><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{participant.certificateId}</p>
  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
    {participant.role!=="participant"&&<span className="rounded-sm bg-accent px-1.5 py-0.5 font-sans text-[10px] font-semibold text-accent-foreground">{participant.role==="presenter"?"Presenter":participant.role==="co_author"?"Co-author":roleLabel(participant.role)}</span>}
    <FeeChip p={participant}/>
    {!participant.email&&<span className="rounded-sm border px-1.5 py-0.5 font-sans text-[10px]" title="No email for self-download; organizer can print the certificate">Print only</span>}
    <span className="inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-sans text-[10px]">{participant.attendedOnline?<Video className="size-3"/>:participant.checkedIn&&<UserCheck className="size-3"/>}{participant.attendedOnline?"Attended online":participant.checkedIn?"Checked in":eventType==="virtual"?"Not attended":"Not checked in"}</span>
  </div>
  <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground"><span className="break-all">{participant.mobile}</span><span className="break-all">{participant.email}</span></div></div></div><DropdownMenu>
  <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-9 shrink-0" aria-label={`More options for ${participant.name}`} title="More options"><MoreVertical className="size-4"/></Button></DropdownMenuTrigger>
  <DropdownMenuContent align="end" className="w-56 max-w-[calc(100vw-2rem)]">
    <DropdownMenuItem onSelect={()=>setDetailsId(participant.id)}><Info/>View details</DropdownMenuItem>
    <DropdownMenuItem onSelect={()=>setEditingId(participant.id)}><Pencil/>Edit details</DropdownMenuItem>
    <>
      <DropdownMenuSeparator/>
      <DropdownMenuLabel>Entry pass</DropdownMenuLabel>
      {draft?<><DropdownMenuItem disabled><Ticket/>View pass</DropdownMenuItem><p className="px-2 pb-1.5 text-xs text-muted-foreground">Passes open after you publish the event.</p></>:<DropdownMenuItem asChild><a href={`/pass/${participant.certificateId}`} target="_blank" rel="noopener noreferrer"><Ticket/>View pass</a></DropdownMenuItem>}
      {participant.mobile&&!draft&&<DropdownMenuItem asChild><a href={passWa(participant)} target="_blank" rel="noopener noreferrer"><MessageCircle/>Send pass</a></DropdownMenuItem>}
      <DropdownMenuSeparator/>
      <DropdownMenuLabel>Attendance</DropdownMenuLabel>
      {participant.attendedOnline
        ?<DropdownMenuItem disabled={participant.certificateIssued} onSelect={()=>void doUndoOnline(participant.id,participant.name)}><UserRoundX/>Remove online</DropdownMenuItem>
        :<>{(eventType!=="virtual"||participant.checkedIn)&&<DropdownMenuItem disabled={participant.checkedIn} onSelect={()=>void doCheckIn(participant.id,participant.name)}><UserCheck/>{participant.checkedIn?"Checked in":"Check in"}</DropdownMenuItem>}
        {isOnlineEvent(eventType)&&!participant.checkedIn&&<DropdownMenuItem onSelect={()=>void doCheckIn(participant.id,participant.name,true)}><Video/>Present online</DropdownMenuItem>}</>}
    </>
    <RosterCommunication person={participant} completed={eventsCompleted} busy={sendingIds.includes(participant.id)} certificateUrl={waLink(participant)} paymentUrl={payWaLink(participant)} eventTitle={eventTitle} passUrl={draft?null:`${window.location.origin}/pass/${participant.certificateId}`} onEmail={()=>void resendOne(participant.id,participant.name,participant.readyNotified||participant.certificateDownloaded)}/>
  </DropdownMenuContent>
</DropdownMenu></div> )}</div>}{editingPerson&&<EditAttendee key={editingPerson.id} person={editingPerson} eventId={selectedEventId} dialogOnly onClose={()=>setEditingId(null)} onDone={(n)=>{setNote(n);void rosterQuery.refetch()}}/>}{detailsPerson&&<Dialog open onOpenChange={(open)=>{if(!open)setDetailsId(null)}}>
  <DialogContent className="max-h-[85dvh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto">
    <DialogHeader><DialogTitle>Participant details</DialogTitle></DialogHeader>
    <dl className="space-y-3 text-sm">
      <div><dt className="text-xs text-muted-foreground">Name</dt><dd className="break-words font-semibold">{detailsPerson.name}{detailsPerson.localName?` · ${detailsPerson.localName}`:""}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Registration ID</dt><dd className="break-all font-mono">{detailsPerson.certificateId}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Contact</dt><dd className="break-all">{detailsPerson.email}</dd><dd className="break-all">{detailsPerson.mobile}</dd></div>
      {(detailsPerson.organization||detailsPerson.designation)&&<div><dt className="text-xs text-muted-foreground">Institution / designation</dt><dd className="break-words">{[detailsPerson.organization,detailsPerson.designation].filter(Boolean).join(" · ")}</dd></div>}
      <div><dt className="text-xs text-muted-foreground">Role</dt><dd>{roleLabel(detailsPerson.role)}</dd></div>
      {detailsPerson.roleDetail&&<div><dt className="text-xs text-muted-foreground">{detailsPerson.role==="presenter"||detailsPerson.role==="co_author"?"Paper title":"Role details"}</dt><dd className="whitespace-pre-wrap break-words">{detailsPerson.roleDetail}</dd></div>}
      <div><dt className="text-xs text-muted-foreground">Registration source</dt><dd>{detailsPerson.source==="excel"?"Excel":detailsPerson.source==="manual"?"Added by organizer":"Web"}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Certificate</dt><dd>{!detailsPerson.certificateEnabled?"Disabled":detailsPerson.certificateDownloaded?"Downloaded":detailsPerson.certificateIssued?"Issued":"Not issued"}</dd>{detailsPerson.readyNotified&&<dd className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground"><MailCheck className="size-3"/>Link emailed</dd>}</div>
    </dl>
  </DialogContent>
</Dialog>}</div>
}