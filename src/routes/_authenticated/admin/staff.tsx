import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LoaderCircle, ShieldCheck, Trash2, UserPlus } from "@/components/icons";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { assignStaffRole, getStaffManagement, revokeStaffRole } from "@/lib/staff-data.functions";

export const Route = createFileRoute("/_authenticated/admin/staff")({
  head: () => ({ meta: [
    { title: "Staff access | CerGeMA" },
    { name: "description", content: "Assign and manage CerGeMA staff access." },
    { property: "og:title", content: "CerGeMA Staff Access" },
    { property: "og:description", content: "Assign and manage CerGeMA staff access." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: StaffPage,
});

const roleLabels = {
  platform_admin: "Platform SuperAdmin",
  org_admin: "Organization Admin",
  event_manager: "Event Manager",
  volunteer: "Volunteer",
} as const;

type Role = keyof typeof roleLabels;

function StaffPage() {
  const { roles } = useStaffAccess();
  const canManage = roles.includes("platform_admin");
  const queryClient = useQueryClient();
  const managementQuery = useQuery({ queryKey: ["staff-management"], queryFn: () => getStaffManagement(), enabled: canManage });
  const [role, setRole] = useState<Role>("volunteer");
  const [organizationId, setOrganizationId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function assign(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await assignStaffRole({ data: {
        email: String(form.get("email")),
        mobileNumber: String(form.get("mobile")),
        role,
        organizationId: role === "platform_admin" ? null : organizationId || null,
      } });
      formElement.reset();
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
      setMessage("Staff access assigned.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Staff access could not be assigned.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(assignmentId: string) {
    setBusy(true);
    setMessage("");
    try {
      await revokeStaffRole({ data: { assignmentId } });
      await queryClient.invalidateQueries({ queryKey: ["staff-management"] });
      setMessage("Staff role removed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Staff role could not be removed.");
    } finally {
      setBusy(false);
    }
  }

  if (!canManage) return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8"><p className="text-sm font-semibold uppercase text-destructive">Restricted</p><h1 className="mt-1 font-display text-4xl font-semibold">Platform administrator required</h1><p className="mt-3 text-muted-foreground">Only a Platform SuperAdmin can assign staff access.</p></main>;
  const data = managementQuery.data;
  return <main className="mx-auto w-full max-w-6xl px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pt-8">
    <p className="text-sm font-semibold uppercase text-primary">Access control</p>
    <h1 className="mt-1 font-display text-4xl font-semibold">Staff access</h1>
    <p className="mt-2 text-muted-foreground">Assign roles only after the staff member has created and confirmed their account.</p>
    <form onSubmit={assign} className="mt-8 grid gap-5 rounded-2xl border bg-card p-5 md:grid-cols-2 md:p-6">
      <div><Label htmlFor="staff-email">Confirmed account email</Label><Input id="staff-email" name="email" type="email" required className="mt-1.5 h-11" /></div>
      <div><Label htmlFor="staff-mobile">OTP mobile number</Label><Input id="staff-mobile" name="mobile" type="tel" placeholder="+919876543210" pattern="^\+[1-9][0-9]{7,14}$" required className="mt-1.5 h-11" /></div>
      <div><Label>Role</Label><Select value={role} onValueChange={(value) => setRole(value as Role)}><SelectTrigger className="mt-1.5 h-11"><SelectValue /></SelectTrigger><SelectContent>{Object.entries(roleLabels).map(([value,label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
      <div><Label>Organization</Label><Select value={organizationId} onValueChange={setOrganizationId} disabled={role === "platform_admin"}><SelectTrigger className="mt-1.5 h-11"><SelectValue placeholder={role === "platform_admin" ? "All organizations" : "Choose organization"} /></SelectTrigger><SelectContent>{data?.organizations.map((organization) => <SelectItem key={organization.id} value={organization.id}>{organization.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="md:col-span-2"><Button disabled={busy || managementQuery.isLoading}>{busy ? <LoaderCircle className="animate-spin" /> : <UserPlus />}Assign access</Button></div>
    </form>
    {message && <p role="status" className="mt-4 rounded-2xl bg-muted p-3 text-sm">{message}</p>}
    <section className="mt-10"><div className="flex items-center gap-3"><ShieldCheck className="size-5 text-primary" /><h2 className="font-display text-2xl font-semibold">Current assignments</h2></div>
      {managementQuery.isLoading ? <p className="mt-5 text-sm text-muted-foreground">Loading staff…</p> : managementQuery.isError ? <p role="alert" className="mt-5 text-sm text-destructive">Staff assignments could not be loaded.</p> : data?.assignments.length ? <div className="mt-5 divide-y border-y">{data.assignments.map((assignment) => <div key={assignment.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="truncate font-medium">{assignment.email}</p><p className="mt-1 text-sm text-muted-foreground">{roleLabels[assignment.role]}{assignment.organizationName ? ` · ${assignment.organizationName}` : " · All organizations"}</p></div><Button type="button" variant="ghost" size="icon" title="Remove role" aria-label={`Remove ${roleLabels[assignment.role]} role from ${assignment.email}`} disabled={busy} onClick={() => void revoke(assignment.id)}><Trash2 /></Button></div>)}</div> : <p className="mt-5 text-sm text-muted-foreground">No staff roles are assigned yet.</p>}
    </section>
  </main>;
}