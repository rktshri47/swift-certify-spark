export type CommitteeGroup = { group: string; names: string };
import type { SpeakerDetails } from "./speaker-details";
import type { PictureFit } from "./picture-fit";
import type { CertificateTemplate } from "./certificate-template";
import type { CertificateBatch } from "./certificate-batch";
export type BilingualText = { en?: string; hi?: string; ar?: string } & Record<string, string | undefined>;

export type Speaker = { name: string; role: string; /** Private storage reference of the photo. */ photo?: string | null; /** Short-lived link to that photo, added when the page is served. */ photoUrl?: string | null } & SpeakerDetails;
export type ScheduleItem = { time: string; title: string };

export type EventContent = {
  show_speakers?: boolean;
  speakers?: Speaker[];
  show_schedule?: boolean;
  schedule?: ScheduleItem[];
  show_downloads?: boolean;
  video_teaser_url?: string;
  /** Position and zoom of the cover picture; absent = centred. */
  cover_fit?: PictureFit;
  committee?: CommitteeGroup[];
  early_fee_inr?: number | null;
};

export type PublicEvent = {
  id: string;
  title: string;
  slug: string;
  eventType: "in_person" | "virtual" | "hybrid";
  startDate: string;
  endDate: string;
  venueName: string | null;
  heroImageUrl: string | null;
  /** A small copy of the cover, only in lists of events. */
  cardImageUrl?: string | null;
  description: BilingualText;
  rules: string | null;
  content: EventContent;
  coHosts: { name: string }[];
  /** Co-hosts, sponsors and partners. The logo link is short-lived and only added on the event's own page. */
  sponsors: { name: string; role: string; logoUrl: string | null }[];
  registrationOpen: boolean;
  completed: boolean;
  organizationName: string;
  /** Call for papers, only when the organizer has turned it on. */
  papers?: { open: boolean; deadline: string | null; tracks: string[]; wordLimit: number } | null;
  fee: { isPaid: boolean; flatFee: number; tiers: { name: string; fee: number; earlyFee: number | null }[]; earlyBirdUntil: string | null; flatEarlyFee: number | null; /** Percent behind the online convenience fee; set only when the participant pays it. */ onlinePercent?: number | undefined };
};

export type CertificateVerification = { poweredBy?: boolean;
  groupName?: string | null; groupRole?: string | null;
  guardianName?: string | null; recipientOrganization?: string | null; designation?: string | null;
  certificateBatch?: CertificateBatch | null;
  certificateId: string;
  participantName: string;
  participantNameLocal: string | null;
  eventTitle: string;
  eventDate: string;
  eventEndDate: string | null;
  organizationName: string;
  certificateHash: string;
  issuedAt: string;
  checkinStatus: boolean;
  checkinTimestamp: string | null;
  role: string;
  roleDetail: string | null;
  /** Other authors of a joint paper, named on a presenter's or co-author's certificate. */
  roleWith?: string[];
  template: CertificateTemplate | null;
};