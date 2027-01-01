import { X } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type AiColourChoice = [string, string];
export const NO_COLOURS: AiColourChoice = ["", ""];
/** Only the colours really chosen; undefined when there are none, so the AI works as it does without them. */
export const chosenColours = (c: AiColourChoice) => { const list = c.filter(Boolean); return list.length ? list : undefined; };

/** Two optional colours for an AI picture. */
export function AiColours({ value, onChange, disabled = false }: { value: AiColourChoice; onChange: (v: AiColourChoice) => void; disabled?: boolean }) {
  const row = (i: 0 | 1, label: string) => {
    const set = (c: string) => onChange(i === 0 ? [c, value[1]] : [value[0], c]);
    return <div className="flex min-w-0 items-center gap-2 text-sm">
      <label className="flex min-w-0 items-center gap-2"><Input type="color" disabled={disabled} className="h-9 w-12 shrink-0 p-1" value={value[i] || "#ffffff"} onChange={(e) => set(e.target.value)} />
        <span className="min-w-0"><span className="block">{label}</span><span className="block text-xs text-muted-foreground">{value[i] || "AI chooses"}</span></span></label>
      {value[i] && <Button type="button" size="icon" variant="ghost" className="size-8 shrink-0" disabled={disabled} aria-label={`Clear ${label.toLowerCase()}`} onClick={() => set("")}><X /></Button>}
    </div>;
  };
  return <fieldset className="min-w-0"><legend className="mb-1.5 text-xs text-muted-foreground">Colours (optional)</legend><div className="grid gap-2 min-[360px]:grid-cols-2">{row(0, "Main colour")}{row(1, "Second colour")}</div></fieldset>;
}
