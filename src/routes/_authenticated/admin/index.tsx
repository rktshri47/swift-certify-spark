import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, QrCode, UsersRound, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StaffEventSelect } from "@/components/StaffEventSelect";
import { getStaffDashboard, getStaffEvents } from "@/lib/staff-data.functions";

export const Route=createFileRoute("/_authenticated/admin/")({
  head:()=>({meta:[{title:"Operations overview | CerGeMA"},{name:"description",content:"Live CerGeMA event operations totals."},{property:"og:title",content:"CerGeMA Operations"},{property:"og:description",content:"Live event operations totals."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"}]}),
  component:Dashboard,
});

function Dashboard(){
  const eventsQuery=useQuery({queryKey:["staff-events"],queryFn:()=>getStaffEvents()});
  const events=eventsQuery.data??[];
  const[selectedEventId,setSelectedEventId]=useState("");
  useEffect(()=>{if(!selectedEventId&&events[0])setSelectedEventId(events[0].id)},[events,selectedEventId]);
  const dashboardQuery=useQuery({queryKey:["staff-dashboard",selectedEventId],queryFn:()=>getStaffDashboard({data:{eventId:selectedEventId}}),enabled:Boolean(selectedEventId)});
  const data=dashboardQuery.data;
  return <main className="p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-primary">Operations</p><div className="mt-2 flex flex-col justify-between gap-5 lg:flex-row lg:items-end"><div><h1 className="font-display text-4xl font-semibold">Live event overview</h1><p className="mt-2 text-muted-foreground">Registration, attendance, certificates, and available credits.</p></div>{events.length>0&&<StaffEventSelect events={events} value={selectedEventId} onValueChange={setSelectedEventId}/>}</div>{eventsQuery.isLoading?<p className="mt-8 text-sm text-muted-foreground">Loading events…</p>:events.length===0?<section className="mt-8 border-y py-10"><h2 className="font-display text-2xl font-semibold">No assigned events</h2><p className="mt-2 text-sm text-muted-foreground">No events are available for your staff role.</p></section>:dashboardQuery.isError?<p role="alert" className="mt-8 text-sm text-destructive">Live totals could not be loaded.</p>:data?<><div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[{label:"Registered",value:data.registered,icon:UsersRound},{label:"Checked in",value:data.checkedIn,icon:QrCode},{label:"Certificates",value:data.certificates,icon:BadgeCheck},{label:"Wallet credits",value:data.walletCredits,icon:WalletCards}].map(({label,value,icon:Icon})=><div key={label} className="rounded-md border bg-card p-5"><Icon className="size-5 text-primary"/><p className="mt-5 text-3xl font-semibold">{value.toLocaleString()}</p><p className="text-sm text-muted-foreground">{label}</p></div>)}</div><section className="mt-6 border-y py-6"><h2 className="font-display text-2xl font-semibold">{data.eventTitle}</h2><p className="mt-1 text-sm text-muted-foreground">{data.organizationName}</p><div className="mt-5 h-2 max-w-2xl overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{width:`${data.registered===0?0:Math.round(data.checkedIn/data.registered*100)}%`}}/></div><div className="mt-3 flex max-w-2xl justify-between text-sm"><span>Gate attendance</span><strong className="text-primary">{data.registered===0?0:Math.round(data.checkedIn/data.registered*100)}%</strong></div><div className="mt-6 flex flex-wrap gap-2"><Button asChild><Link to="/admin/hub/$eventId" params={{eventId:selectedEventId}}>Open event hub <ArrowRight/></Link></Button><Button asChild variant="outline"><Link to="/admin/scan" search={{eventId:selectedEventId}}>Open scanner</Link></Button></div></section></>:null}</main>
}