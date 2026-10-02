import { CalendarDays } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type StaffEventOption = {
  id: string;
  title: string;
  organizationName: string;
};

export function StaffEventSelect({ events, value, onValueChange }: { events: StaffEventOption[]; value: string; onValueChange: (value: string) => void }) {
  return <div className="flex w-full max-w-xl items-center gap-2"><CalendarDays className="size-5 shrink-0 text-muted-foreground"/><Select value={value} onValueChange={onValueChange}><SelectTrigger className="h-11 bg-card"><SelectValue placeholder="Select an event"/></SelectTrigger><SelectContent>{events.map((event)=><SelectItem key={event.id} value={event.id}>{event.title} · {event.organizationName}</SelectItem>)}</SelectContent></Select></div>;
}