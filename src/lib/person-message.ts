/** Messages organisers send by hand: the text is only a start, they can change it before sending. */

/** A mobile number the way WhatsApp links want it; ten digits are taken as Indian. */
export function whatsappNumber(mobile: string): string {
  const digits = mobile.replace(/\D/g, "").replace(/^0+/, "");
  return digits.length === 10 ? `91${digits}` : digits;
}

export function passOnWhatsapp(p: { name: string; mobile: string }, passUrl: string): string {
  return `https://wa.me/${whatsappNumber(p.mobile)}?text=${encodeURIComponent(`Hello ${p.name}, your entry pass: ${passUrl}`)}`;
}

/** Opens the organiser's own mail app. `passUrl` is null while the event is a draft, because the pass is not open yet. */
export function emailPerson(p: { name: string; email: string }, eventTitle: string, passUrl: string | null): string {
  const lines = [`Hello ${p.name},`, "", passUrl ? `Your entry pass for "${eventTitle}":` : `This is about "${eventTitle}".`, ...(passUrl ? [passUrl] : []), "", "Thank you."];
  return `mailto:${encodeURIComponent(p.email)}?subject=${encodeURIComponent(eventTitle)}&body=${encodeURIComponent(lines.join("\r\n"))}`;
}
