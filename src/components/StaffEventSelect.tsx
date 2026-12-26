import { CalendarDays } from "@/components/icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type StaffEventOption = {
  id: string;
  title: string;
  organizationName: string;
};

export function StaffEventSelect({ events, value, onValueChange }: { events: StaffEventOption[]; value: string; onValueChange: (value: string) => void }) {
  return <div className="flex w-full min-w-0 max-w-xl items-center gap-2"><CalendarDays className="size-5 shrink-0 text-muted-foreground"/><div className="min-w-0 flex-1"><Select value={value} onValueChange={onValueChange}><SelectTrigger className="h-11 w-full min-w-0 bg-card"><SelectValue placeholder="Select an event"/></SelectTrigger><SelectContent className="max-w-[calc(100vw-2rem)]">{events.map((event)=><SelectItem key={event.id} value={event.id} className="whitespace-normal"><span className="font-medium">{event.title}</span><span className="block text-xs text-muted-foreground">{event.organizationName}</span></SelectItem>)}</SelectContent></Select></div></div>;
}
