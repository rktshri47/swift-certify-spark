import type { CertificateTemplate } from "./certificate-template";
export type BilingualText = { en?: string; hi?: string; ar?: string } & Record<string, string | undefined>;

export type Speaker = { name: string; role: string };
export type ScheduleItem = { time: string; title: string };

export type EventContent = {
  show_speakers?: boolean;
  speakers?: Speaker[];
  show_schedule?: boolean;
  schedule?: ScheduleItem[];
  show_downloads?: boolean;
  video_teaser_url?: string;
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
  description: BilingualText;
  rules: string | null;
  content: EventContent;
  coHosts: { name: string }[];
  sponsors: { name: string }[];
  registrationOpen: boolean;
  completed: boolean;
  organizationName: string;
  fee: { isPaid: boolean; flatFee: number; tiers: { name: string; fee: number; earlyFee: number | null }[]; earlyBirdUntil: string | null };
};

export type CertificateVerification = {
  certificateId: string;
  participantName: string;
  participantNameLocal: string | null;
  eventTitle: string;
  eventDate: string;
  organizationName: string;
  /** Issuer passed CerGeMA's institution check (organizations.is_verified). */
  organizationVerified: boolean;
  /** HQ the issuing branch belongs to, if any. */
  parentOrganizationName: string | null;
  certificateHash: string;
  issuedAt: string;
  checkinStatus: boolean;
  checkinTimestamp: string | null;
  checkoutTimestamp: string | null;
  role: string;
  roleDetail: string | null;
  template: CertificateTemplate | null;
};