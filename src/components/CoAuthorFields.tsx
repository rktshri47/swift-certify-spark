import { Plus, X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type Co = { name: string; affiliation: string; email: string };

/** Everyone who wrote the paper besides the main author, in the paper's order. The email is optional: it links a registered co-author's own certificate. */
export function CoAuthorFields({ value, onChange }: { value: Co[]; onChange: (v: Co[]) => void }) {
  const set = (i: number, k: keyof Co, v: string) => onChange(value.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  return <div className="space-y-2">
    <Label>Co-authors</Label>
    {value.map((c, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2">
      <Input aria-label={`Co-author ${i + 1} name`} placeholder="Name" maxLength={120} value={c.name} onChange={(e) => set(i, "name", e.target.value)} />
      <Input aria-label={`Co-author ${i + 1} institution`} placeholder="Institution" maxLength={200} value={c.affiliation} onChange={(e) => set(i, "affiliation", e.target.value)} />
      <Button type="button" size="icon" variant="ghost" aria-label={`Remove co-author ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))}><X /></Button>
      <Input className="col-span-2" type="email" aria-label={`Co-author ${i + 1} email`} placeholder="Email (optional)" maxLength={160} value={c.email} onChange={(e) => set(i, "email", e.target.value)} />
    </div>)}
    {value.length < 10 && <Button type="button" size="sm" variant="outline" onClick={() => onChange([...value, { name: "", affiliation: "", email: "" }])}><Plus />Add co-author</Button>}
    {value.length > 0 && <p className="text-xs text-muted-foreground">Keep the order written on the paper. With an email, a registered co-author's own certificate mentions this paper.</p>}
  </div>;
}
