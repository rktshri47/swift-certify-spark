export type RosterActionPerson = {
  checkedIn: boolean;
  certificateEnabled: boolean;
  certificateDownloaded: boolean;
  readyNotified: boolean;
  paymentStatus: string;
  feeDue: number;
};

// Presentation only: the server remains authoritative for eligibility and sending.
export function rosterActions(p: RosterActionPerson, completed: boolean) {
  const whatsappCertificateLink = p.checkedIn && p.certificateEnabled && p.paymentStatus !== "pending";
  const certificateLink = completed && whatsappCertificateLink;
  return {
    certificateLink,
    whatsappCertificateLink,
    sendEmail: certificateLink && !p.readyNotified && !p.certificateDownloaded,
    shareCertificate: certificateLink && !p.certificateDownloaded,
    payLink: p.paymentStatus === "pending" && p.feeDue > 0,
    more: certificateLink && (p.readyNotified || p.certificateDownloaded),
  };
}