import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PARTICIPANT_ROLES, type ParticipantRole } from "@/lib/participant-roles";

export type RoleValue = { role: ParticipantRole; roleDetail: string; certificateEnabled: boolean };

export function RoleFields({ value, onChange, idPrefix }: { value: RoleValue; onChange: (v: RoleValue) => void; idPrefix: string }) {
  const def = PARTICIPANT_ROLES.find((r) => r.id === value.role);
  return <div className="grid gap-3 rounded-2xl border p-3">
    <div className="grid gap-1">
      <Label htmlFor={`${idPrefix}-role`}>Certificate as</Label>
      <select id={`${idPrefix}-role`} className="h-9 rounded-md border bg-background px-2 text-sm" value={value.role} onChange={(e) => onChange({ ...value, role: e.target.value as ParticipantRole })}>
        {PARTICIPANT_ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
      </select>
    </div>
    {def?.detail && <div className="grid gap-1"><Label htmlFor={`${idPrefix}-detail`}>{def.detail}</Label><Input id={`${idPrefix}-detail`} maxLength={200} value={value.roleDetail} onChange={(e) => onChange({ ...value, roleDetail: e.target.value })} /></div>}
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.certificateEnabled} onChange={(e) => onChange({ ...value, certificateEnabled: e.target.checked })} />Give this person a certificate</label>
  </div>;
}
