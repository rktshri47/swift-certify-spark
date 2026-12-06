import { MessageCircle, Send } from "lucide-react";
import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { rosterActions, type RosterActionPerson } from "@/lib/roster-actions";

type Person = RosterActionPerson & { id: string; name: string; email: string; mobile: string };
export function RosterCommunication({ person, completed, busy, certificateUrl, paymentUrl, onEmail }: {
  person: Person;
  completed: boolean;
  busy: boolean;
  certificateUrl: string;
  paymentUrl: string;
  onEmail: () => void;
}) {
  const actions = rosterActions(person, completed);
  return <>
    {actions.payLink && person.mobile && <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Payment</DropdownMenuLabel>
      <DropdownMenuItem asChild><a href={paymentUrl} target="_blank" rel="noopener noreferrer"><MessageCircle />Send pay link</a></DropdownMenuItem>
    </>}
    {actions.certificateLink && (person.email || person.mobile) && <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Certificate</DropdownMenuLabel>
      {person.email && <DropdownMenuItem disabled={busy} onSelect={onEmail}><Send />{busy ? "Sending…" : person.readyNotified ? "Resend email" : "Email link"}</DropdownMenuItem>}
      {person.mobile && <DropdownMenuItem asChild><a href={certificateUrl} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp link</a></DropdownMenuItem>}
    </>}
  </>;
}