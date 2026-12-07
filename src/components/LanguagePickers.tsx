import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LANGUAGES } from "@/lib/languages";

export function LangPickers({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const labels = ["Main language", "Second language (optional)"];
  return <div className="grid gap-2 sm:grid-cols-2">{labels.map((l, i) => <label key={l} className="text-xs text-muted-foreground">{l}<Select value={value[i] ?? "none"} onValueChange={(v) => { const n = [...value]; if (v === "none") n.splice(i, 1); else n[i] = v; onChange(n.filter(Boolean).slice(0, labels.length)); }}><SelectTrigger className="mt-1"><SelectValue /></SelectTrigger><SelectContent>{i > 0 && <SelectItem value="none">— None —</SelectItem>}{LANGUAGES.filter((x) => x.code === value[i] || !value.includes(x.code)).map((x) => <SelectItem key={x.code} value={x.code}>{x.name} · {x.native}</SelectItem>)}</SelectContent></Select></label>)}</div>;
}
