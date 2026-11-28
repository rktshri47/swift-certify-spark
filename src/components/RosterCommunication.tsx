import { MailCheck, MessageCircle, MoreHorizontal, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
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
    {person.readyNotified && !person.certificateDownloaded && <span title="Certificate link emailed (delivery and reading are not confirmed)" aria-label="Certificate link emailed" className="inline-grid size-8 place-items-center text-muted-foreground"><MailCheck className="size-4" /></span>}
    {actions.payLink && person.mobile && <Button size="sm" variant="ghost" asChild><a href={paymentUrl} target="_blank" rel="noopener noreferrer" aria-label={`Share payment link with ${person.name} on WhatsApp`}><MessageCircle />Send pay link</a></Button>}
    {actions.shareCertificate && person.mobile && <Button size="sm" variant="ghost" asChild><a href={certificateUrl} target="_blank" rel="noopener noreferrer" aria-label={`Share certificate link with ${person.name} on WhatsApp`}><MessageCircle />WhatsApp link</a></Button>}
    {actions.sendEmail && person.email && <Button size="sm" variant="ghost" disabled={busy} onClick={onEmail}><Send />{busy ? "Sending…" : "Email certificate link"}</Button>}
    {actions.more && (person.email || person.mobile) && <DropdownMenu>
      <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="size-8 shrink-0" aria-label={`More options for ${person.name}`} title="More options"><MoreHorizontal className="size-4" /></Button></DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {person.email && <DropdownMenuItem disabled={busy} onSelect={onEmail}><Send />{person.readyNotified ? "Resend certificate link by email" : "Email certificate link"}</DropdownMenuItem>}
        {person.mobile && <DropdownMenuItem asChild><a href={certificateUrl} target="_blank" rel="noopener noreferrer"><MessageCircle />Share certificate link via WhatsApp</a></DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>}
  </>;
}