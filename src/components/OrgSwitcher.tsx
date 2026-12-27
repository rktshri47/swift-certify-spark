import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2, Check, ChevronDown, Globe, Plus } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { getOrgOverview } from "@/lib/staff-data.functions";
import { PLATFORM_SCOPE, useActiveOrgId } from "@/hooks/use-active-org";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { TIER_LABEL, WorkspaceDialog } from "@/components/OrgDialogs";

/** Header dropdown: shows the active organization, switches between them, and starts a new one. */
export function OrgSwitcher({ canCreate }: { canCreate: boolean }) {
  const [active, setActive] = useActiveOrgId();
  const { roles } = useStaffAccess();
  const isPlatformAdmin = roles.includes("platform_admin");
  const q = useQuery({ queryKey: ["org-overview", null], queryFn: () => getOrgOverview({ data: { organizationId: null } }) });
  const orgs = q.data?.orgs ?? [];
  const current = active === PLATFORM_SCOPE ? undefined : (orgs.find((o) => o.id === active) ?? orgs[0]);
  const platformActive = active === PLATFORM_SCOPE;
  const [open, setOpen] = useState(false); const [create, setCreate] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, [open]);
  if (!current && !canCreate && !isPlatformAdmin) return null;
  return <div ref={box} className="relative min-w-0">
    <Button variant="outline" size="sm" className="max-w-[220px] sm:max-w-xs" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
      {platformActive ? <Globe /> : <Building2 />}<span className="truncate">{platformActive ? "Platform (All organizations)" : current?.name ?? "Organization"}</span><ChevronDown className="opacity-60" />
    </Button>
    {open && <div role="menu" className="absolute left-0 top-full z-50 mt-1 w-72 rounded-md border bg-card p-1 shadow-lg">
      {isPlatformAdmin && <button role="menuitem" onClick={() => { setActive(PLATFORM_SCOPE); setOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted">
        <Globe className="size-4 text-primary" />
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">Platform (All organizations)</span><span className="text-xs text-muted-foreground">Whole platform control</span></span>
        {platformActive && <Check className="size-4 text-primary" />}
      </button>}
      {isPlatformAdmin && <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase text-muted-foreground">Organizations</p>}
      {orgs.map((o) => <button key={o.id} role="menuitem" onClick={() => { setActive(o.id); setOpen(false); }} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted">
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{o.name}</span><span className="text-xs text-muted-foreground">{TIER_LABEL[o.tier] ?? o.tier} plan</span></span>
        {o.id === current?.id && <Check className="size-4 text-primary" />}
      </button>)}
      {canCreate && <button role="menuitem" onClick={() => { setOpen(false); setCreate(true); }} className="mt-1 flex w-full items-center gap-2 rounded-md border-t px-3 py-2 text-left text-sm font-medium text-primary hover:bg-muted"><Plus className="size-4" />Create new organization</button>}
    </div>}
    {create && <WorkspaceDialog onClose={() => setCreate(false)} />}
  </div>;
}
