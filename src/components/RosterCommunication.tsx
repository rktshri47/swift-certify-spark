import { Mail, MessageCircle, Send } from "@/components/icons";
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
  const digits = person.mobile.replace(/\D/g, "").replace(/^0+/, "");
  const whatsappNumber = digits.length === 10 ? `91${digits}` : digits;
  return <>
    {(person.mobile || person.email) && <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Contact</DropdownMenuLabel>
      {person.mobile && <DropdownMenuItem asChild><a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp chat</a></DropdownMenuItem>}
      {person.email && <DropdownMenuItem asChild><a href={`mailto:${encodeURIComponent(person.email)}`}><Mail />Email person</a></DropdownMenuItem>}
    </>}
    {actions.payLink && person.mobile && <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Payment</DropdownMenuLabel>
      <DropdownMenuItem asChild><a href={paymentUrl} target="_blank" rel="noopener noreferrer"><MessageCircle />Send pay link</a></DropdownMenuItem>
    </>}
    {person.email && (actions.certificateLink || (actions.whatsappCertificateLink && person.mobile)) && <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel>Certificate</DropdownMenuLabel>
      {actions.certificateLink && person.email && <DropdownMenuItem disabled={busy} onSelect={onEmail}><Send />{busy ? "Sending…" : person.readyNotified ? "Resend email" : "Email link"}</DropdownMenuItem>}
      {actions.whatsappCertificateLink && person.mobile && person.email && <DropdownMenuItem asChild><a href={certificateUrl} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp link</a></DropdownMenuItem>}
    </>}
  </>;
}