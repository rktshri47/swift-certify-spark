import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { LoaderCircle, Save, WalletCards } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { getPlatformSettings, updatePlatformSettings } from "@/lib/staff-data.functions";

export const Route=createFileRoute("/_authenticated/admin/settings")({
  head:()=>({meta:[{title:"Platform settings | CerGeMA"},{name:"description",content:"Manage CerGeMA certificate quotas and credit rates."},{property:"og:title",content:"CerGeMA Platform Settings"},{property:"og:description",content:"Manage certificate quotas and credit rates."},{property:"og:type",content:"website"},{name:"twitter:card",content:"summary"}]}),
  component:SettingsPage,
});

function SettingsPage(){
  const{roles}=useStaffAccess();
  const canConfigure=roles.includes("platform_admin");
  const queryClient=useQueryClient();
  const settingsQuery=useQuery({queryKey:["platform-settings"],queryFn:()=>getPlatformSettings(),enabled:canConfigure});
  const[quota,setQuota]=useState([1000]);
  const[rate,setRate]=useState([1]);
  const[saving,setSaving]=useState(false);
  const[message,setMessage]=useState("");
  useEffect(()=>{if(settingsQuery.data){setQuota([settingsQuery.data.quota]);setRate([settingsQuery.data.rate])}},[settingsQuery.data]);
  async function save(){setSaving(true);setMessage("");try{await updatePlatformSettings({data:{quota:quota[0]??1000,rate:rate[0]??1}});await queryClient.invalidateQueries({queryKey:["platform-settings"]});setMessage("Settings saved.")}catch{setMessage("Settings could not be saved.")}finally{setSaving(false)}}
  if(!canConfigure)return <main className="max-w-3xl p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-destructive">Restricted</p><h1 className="mt-1 font-display text-4xl font-semibold">Platform administrator required</h1><p className="mt-3 text-muted-foreground">Your staff role does not permit access to platform settings.</p></main>;
  return <main className="max-w-3xl p-4 pb-24 md:p-8"><p className="text-sm font-semibold uppercase text-primary">Organization</p><h1 className="mt-1 font-display text-4xl font-semibold">Platform settings</h1>{settingsQuery.isLoading?<p className="mt-8 text-sm text-muted-foreground">Loading settings…</p>:settingsQuery.isError?<p role="alert" className="mt-8 text-sm text-destructive">Settings could not be loaded.</p>:<section className="mt-8 rounded-md border bg-card p-6"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-md bg-primary/10 text-primary"><WalletCards/></span><div><h2 className="font-semibold">Certificate allocation</h2><p className="text-sm text-muted-foreground">Institutional Pro plan defaults</p></div></div><div className="mt-8"><div className="flex justify-between text-sm"><label>Monthly certificate quota</label><strong>{(quota[0]??1000).toLocaleString()}</strong></div><Slider value={quota} onValueChange={setQuota} min={100} max={15000} step={100} className="mt-4"/></div><div className="mt-8"><div className="flex justify-between text-sm"><label>Credit to INR rate</label><strong>₹{(rate[0]??1).toFixed(2)}</strong></div><Slider value={rate} onValueChange={setRate} min={0.5} max={2} step={0.05} className="mt-4"/></div><Button className="mt-8" disabled={saving} onClick={()=>void save()}>{saving?<LoaderCircle className="animate-spin"/>:<Save/>}Save changes</Button>{message&&<p role="status" className="mt-3 text-sm text-muted-foreground">{message}</p>}<p className="mt-3 text-xs text-muted-foreground">Platform-level changes require a platform administrator role.</p></section>}</main>
}