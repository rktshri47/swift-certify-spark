import { PageTitle } from "@/components/PageTitle";
import { parseVideoUrl } from "@/lib/video-utils";
import { TeaserVideoField } from "@/components/TeaserVideo";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { ArrowLeft, Award, CheckCircle2, ExternalLink, Eye, ImagePlus, LoaderCircle, MailCheck, Plus, Save, Trash2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiWriter } from "@/components/AiWriter";
import { Fold } from "@/components/Fold";
import { useStaffAccess } from "@/components/StaffAccessGate";
import { langInfo } from "@/lib/languages";
import { LangPickers } from "@/components/LanguagePickers";
import { CoverImageStudio } from "@/components/CoverImageStudio";
import type { FlyerEvent } from "@/components/FlyerScanner";
import { EventStart } from "@/components/EventStart";
import { UpgradeDialog } from "@/components/OrgDialogs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { freshCopy } from "@/lib/event-planning";
import { isOnlineEvent, JOIN_OPENS_MINUTES, meetingLink } from "@/lib/online-join";
import { clampGroupSize, GROUP_SIZE, lockDayToIso, lockIsoToDay } from "@/lib/groups";
import { batchDates, batchProblem } from "@/lib/event-kind";
import { eventWhen, isoToIst, istToIso, outsideEvent } from "@/lib/event-dates";
import { CertificateBatchFields } from "./CertificateBatchFields";
import { certificateBatchSchema, readCertificateBatch, type CertificateBatch } from "@/lib/certificate-batch";
import { earlyBirdWarning, type FeeTier } from "@/lib/event-fees";
import { getPaperSettingsForCopy, savePaperSettings } from "@/lib/abstract.functions";
import { LEVEL_LABEL, PASS_LABEL, planFullEvent, type EventLevel } from "@/lib/event-level";
import { completeEventAndNotify, getEventEditorData, saveEvent, turnIntoFullEvent, setOrganizationLanguages, uploadPartnerLogo } from "@/lib/staff-data.functions";
import { toast } from "sonner";
import { pictureFitSchema, type PictureFit } from "@/lib/picture-fit";
import { BIO_MAX, linkedinUrl, speakerDetails, type SpeakerDetails } from "@/lib/speaker-details";
import { firstGap, partnerGap, scheduleGap, speakerGap } from "@/lib/event-rows";
import { useActiveOrgId } from "@/hooks/use-active-org";
import { normalizeCommittee } from "@/lib/committee";
import { OnlineChargeChoice } from "@/components/OnlineChargeChoice";
import { ratesFor } from "@/lib/convenience-fee";
import { PartnerLogoLink } from "@/components/PartnerLogoLink";
import type { CommitteeGroup } from "@/lib/cergema.types";

type Speaker = { name: string; role: string; photo?: string | null } & SpeakerDetails; type Partner = { name: string; role: string; logoUrl: string | null }; type Slot = { time: string; title: string };
type Form = { certificateBatch: CertificateBatch | null; id: string | null; organizationId: string; title: string; slug: string; eventType: "in_person" | "virtual" | "hybrid"; startDate: string; endDate: string; venueName: string; meetingUrl: string; joinNote: string; recordingUrl: string; heroImageUrl: string; coverFit: PictureFit | null; descriptions: Record<string, string>; rules: string; speakers: Speaker[]; schedule: Slot[]; videoTeaserUrl: string; partners: Partner[]; isPublished: boolean; isRegistrationOpen: boolean; isCompleted: boolean; allowPapers: boolean; hasAwards: boolean; isPaid: boolean; feeInr: number; feePaidBy: "participant" | "organizer"; allowSpotPayment: boolean; feeTiers: FeeTier[]; earlyBirdUntil: string; earlyBirdOn: boolean; earlyFeeInr: number | null; committee: CommitteeGroup[]; certificateOnly: boolean; groupsEnabled: boolean; groupMaxSize: number; groupSwitchAllowed: boolean; groupLockDay: string };
const blank = (org: string): Form => ({ certificateBatch: null, id: null, organizationId: org, title: "", slug: "", eventType: "in_person", startDate: "", endDate: "", venueName: "", meetingUrl: "", joinNote: "", recordingUrl: "", heroImageUrl: "", coverFit: null, descriptions: {}, rules: "", speakers: [], schedule: [], videoTeaserUrl: "", partners: [], isPublished: false, isRegistrationOpen: true, isCompleted: false, allowPapers: false, hasAwards: false, isPaid: false, feeInr: 0, feePaidBy: "organizer", allowSpotPayment: true, feeTiers: [], earlyBirdUntil: "", earlyBirdOn: false, earlyFeeInr: null, committee: [], certificateOnly: false, groupsEnabled: false, groupMaxSize: GROUP_SIZE.usual, groupSwitchAllowed: true, groupLockDay: "" });
/** Paper call typed (or read from a brochure) while the event is still new; saved right after the event is created. */
const noPapers = { enabled: false, deadline: "", tracks: "", wordLimit: 300 };
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

/** Extra sections (e.g. paper settings) register a saver; "Save event" runs it. It returns an error message or null. */
type ExtraSaver = () => Promise<string | null>;
const ExtraSaveCtx = createContext<React.MutableRefObject<Set<ExtraSaver>> | null>(null);
/** Paper themes / last date read from a brochure or web page; the paper settings card picks them up. */
type PaperIntake = NonNullable<FlyerEvent["papers"]>;
const PaperIntakeCtx = createContext<PaperIntake | null>(null);
export const usePaperIntake = () => useContext(PaperIntakeCtx);
export function useRegisterExtraSave(fn: ExtraSaver) { const ref = useContext(ExtraSaveCtx); useEffect(() => { if (!ref) return; ref.current.add(fn); return () => { ref.current.delete(fn); }; }); }

export function EventEditor({ eventId, embedded = false, openAt, extraSection, afterPartners }: { /** Card to open and scroll to on arrival. */ openAt?: "status" | "program" | "details" | undefined; eventId?: string | undefined; embedded?: boolean; extraSection?: React.ReactNode | ((eventId: string) => React.ReactNode); afterPartners?: React.ReactNode } = {}) {
  const load = useServerFn(getEventEditorData); const save = useServerFn(saveEvent); const complete = useServerFn(completeEventAndNotify); const qc = useQueryClient(); const navigate = useNavigate();
  const { data, isLoading } = useQuery({ queryKey: ["event-editor"], queryFn: () => load() }); const { roles } = useStaffAccess(); const hubSearch = { eventId };
  const copyPapers = useServerFn(getPaperSettingsForCopy);
  const [planning, setPlanning] = useState(false); const [plans, setPlans] = useState(false);
  // Which pass a new full event should use, when the organizer holds a choice.
  const [wantLevel, setWantLevel] = useState<EventLevel | null>(null);
  const turn = useServerFn(turnIntoFullEvent); const [turnAsk, setTurnAsk] = useState(false); const [turning, setTurning] = useState(false);
  async function turnFull() {
    if (!form?.id) return;
    setTurning(true);
    try {
      const r = await turn({ data: { eventId: form.id, level: wantLevel } });
      if (!r.ok) { if ("blocked" in r) setPlans(true); else toast.error(r.message); return; }
      keep({ certificateOnly: false });
      for (const key of ["event-editor", "event-report", "org-overview", "staff-events", "my-hosted"]) void qc.invalidateQueries({ queryKey: [key] });
      toast.success("This is now a full event. Fill in the page, then make it visible.");
    } catch { toast.error("Could not change this. Please try again."); }
    finally { setTurning(false); setTurnAsk(false); }
  }
  const [startComplete, setStartComplete] = useState(false);
  const pageRef = useRef<HTMLElement>(null);
  const continueToSettings = () => { setStartComplete(true); };
  useEffect(() => { pageRef.current?.scrollIntoView({ block: "start" }); }, [startComplete]);
  // The event as it was last loaded or saved, to know when the preview would be out of date.
  const [savedAs, setSavedAs] = useState("");
  /** A change the server has already made, so it does not count as unsaved. */
  const keep = (patch: Partial<Form>) => { setForm((f) => f && { ...f, ...patch }); setSavedAs((s) => (s ? JSON.stringify({ ...JSON.parse(s), ...patch }) : s)); };
  const [form, setForm] = useState<Form | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [flyerNotes, setFlyerNotes] = useState(""); const [paperIntake, setPaperIntake] = useState<PaperIntake | null>(null); const [papers, setPapers] = useState(noPapers); const savePapers = useServerFn(savePaperSettings); const [coverPreview, setCoverPreview] = useState<Record<string, string>>({});
  /** The event name the AI made up, until the organizer edits it. */
  const [aiTitle, setAiTitle] = useState("");
  const formRef = useRef<HTMLFormElement>(null); const [activeOrg] = useActiveOrgId(); const [refetched, setRefetched] = useState(false);
  useEffect(() => {
    if (!data || form) return;
    const wanted = hubSearch.eventId;
    if (wanted === "new") { const org = data.organizations.find((o) => o.id === activeOrg) ?? data.organizations[0]; if (org) setForm(blank(org.id)); return; }
    if (wanted) { const e = data.events.find((x) => x.id === wanted); if (e) pick(e.id); else if (!refetched) { setRefetched(true); void qc.invalidateQueries({ queryKey: ["event-editor"] }); } return; }
    const org = data.organizations.find((o) => o.id === activeOrg) ?? data.organizations[0];
    if (org) setForm(blank(org.id));
  }, [data, activeOrg]);

  async function pick(id: string, copy = false) {
    const e = data?.events.find((x) => x.id === id); if (!e) return;
    if (copy && e.organization_id !== form?.organizationId) throw new Error("Choose an event from this organization.");
    const copiedPapers = copy ? await copyPapers({ data: { eventId: id } }) : null;
    setMsg("");
    const d = (e.description_bilingual ?? {}) as Record<string, string>; const c = (e.event_page_content ?? {}) as { speakers?: Speaker[]; schedule?: Slot[]; video_teaser_url?: string; allow_papers?: boolean; has_awards?: boolean; committee?: unknown[]; early_fee_inr?: number | null; cover_fit?: unknown };
    const loaded: Form = { certificateBatch: readCertificateBatch(e.event_page_content), certificateOnly: Boolean(e.certificate_only), allowPapers: Boolean(c.allow_papers), hasAwards: Boolean(c.has_awards), id: e.id, organizationId: e.organization_id, title: e.title, slug: e.slug, eventType: e.event_type, startDate: isoToIst(e.start_date), endDate: isoToIst(e.end_date), venueName: e.venue_name ?? "", meetingUrl: e.event_online_settings?.meeting_url ?? "", joinNote: e.event_online_settings?.join_note ?? "", recordingUrl: e.event_online_settings?.recording_url ?? "", heroImageUrl: e.hero_image_url ?? "", coverFit: pictureFitSchema.safeParse(c.cover_fit).data ?? null, descriptions: { ...d }, rules: e.rules_and_guidelines ?? "", speakers: c.speakers ?? [], schedule: c.schedule ?? [], videoTeaserUrl: c.video_teaser_url ?? "", partners: (Array.isArray(e.sponsors) ? e.sponsors : []).map((p: any) => ({ name: String(p?.name ?? ""), role: String(p?.role ?? ""), logoUrl: typeof p?.logoUrl === "string" ? p.logoUrl : null })), isPublished: e.is_published, isRegistrationOpen: e.is_registration_open, isCompleted: e.is_completed, isPaid: Boolean(e.is_paid), feeInr: e.registration_fee_inr ?? 0, feePaidBy: e.online_fee_on_top ? "participant" : "organizer", allowSpotPayment: e.allow_spot_payment ?? true, feeTiers: Array.isArray((e as any).fee_tiers) ? ((e as any).fee_tiers as FeeTier[]) : [], earlyBirdUntil: (e as any).early_bird_until ? String((e as any).early_bird_until).slice(0, 10) : "", earlyBirdOn: Boolean((e as any).early_bird_until), earlyFeeInr: c.early_fee_inr ?? null, committee: normalizeCommittee(c.committee), groupsEnabled: e.groups_enabled, groupMaxSize: e.group_max_size, groupSwitchAllowed: e.group_switch_allowed, groupLockDay: lockIsoToDay(e.group_lock_at) };
    if (copy) {
      const draft = { ...freshCopy(loaded), meetingUrl: "", joinNote: "", recordingUrl: "", certificateOnly: false, certificateBatch: null, groupLockDay: "" };
      draft.slug = `${slugify(draft.title).slice(0, 70)}-${crypto.randomUUID().slice(0, 6)}`;
      setForm(draft); setPapers(copiedPapers ?? noPapers); setPaperIntake(null); setFlyerNotes("");
    } else { setForm(loaded); setSavedAs(JSON.stringify(loaded)); }
  }
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => f && { ...f, [k]: v });

  const [confirmDone, setConfirmDone] = useState(false); const [notify, setNotify] = useState(true);
  async function finish(sendEmails: boolean) {
    if (!form?.id) return;
    setBusy(true); setMsg(""); setConfirmDone(false);
    try {
      const r = await complete({ data: { eventId: form.id, origin: window.location.origin, notify: sendEmails } });
      if (r.ok) { keep({ isCompleted: true, isRegistrationOpen: false }); setMsg(sendEmails ? `Saved. Event completed. Emails sent: ${r.sent}${r.failed ? `, failed: ${r.failed}` : ""}.` : "Saved. Event completed."); await qc.invalidateQueries({ queryKey: ["event-editor"] }); } else setMsg(r.message);
    } catch { setMsg("Could not complete the event."); } finally { setBusy(false); }
  }

  /** Saves certificate purpose and dates, then opens People. Returns a message or null. */
  async function createBatch(title: string, details: CertificateBatch): Promise<string | null> {
    const parsed = certificateBatchSchema.safeParse(details);
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "Please check the dates.";
    const date = parsed.data.issueDate;
    if (!form) return "Please try again.";
    const problem = batchProblem(title, date); if (problem) return problem;
    const name = title.trim().slice(0, 160); const days = batchDates(date);
    const r = await save({ data: { ...blank(form.organizationId), title: name, slug: `${slugify(name).slice(0, 70) || "certificates"}-${crypto.randomUUID().slice(0, 6)}`, startDate: istToIso(days.startDate), endDate: istToIso(days.endDate), timezone: "Asia/Kolkata", venueName: null, heroImageUrl: null, rules: null, videoTeaserUrl: null, earlyBirdUntil: null, isRegistrationOpen: false, certificateOnly: true, certificateBatch: parsed.data } });
    if (!r.ok) return r.message;
    for (const key of ["event-editor", "org-overview", "staff-events", "my-hosted"]) void qc.invalidateQueries({ queryKey: [key] });
    void navigate({ to: "/admin/hub/$eventId", params: { eventId: r.id }, search: { tab: "participants" } });
    return null;
  }

  const extraSave = useRef<Set<ExtraSaver>>(new Set());
  const ready = !!form?.id;
  useEffect(() => {
    if (!openAt || !ready) return;
    // "details" can mark two cards (the place and the description), only those still empty.
    const cards = [...(formRef.current?.querySelectorAll(`[data-row="${openAt}"]`) ?? [])];
    for (const card of cards) card.querySelector("details")?.setAttribute("open", "");
    cards[0]?.scrollIntoView({ block: openAt === "details" ? "start" : "center" });
  }, [openAt, ready]);
  const unsaved = !!form?.id && !!savedAs && JSON.stringify(form) !== savedAs;
  /** Saves first, then shows the saved page. The tab opens at once, because browsers block one that opens later. */
  async function saveAndPreview() {
    if (!form?.id || !formRef.current?.reportValidity()) return;
    const tab = window.open("about:blank", "_blank");
    if (!(await saveForm())) { tab?.close(); return; }
    const url = `/preview/${form.id}`;
    if (tab) tab.location.href = url; else void navigate({ to: "/preview/$eventId", params: { eventId: form.id } });
  }
  async function saveForm(): Promise<boolean> {
    if (!form) return false;
    const gap = form.certificateOnly ? null : firstGap(form);
    if (gap) {
      setMsg(gap.message);
      const row = formRef.current?.querySelector(`[data-row="${gap.row}"]`);
      row?.closest("details")?.setAttribute("open", ""); row?.scrollIntoView({ block: "center" });
      return false;
    }
    setBusy(true); setMsg("");
    const online = !form.certificateOnly && isOnlineEvent(form.eventType);
    try {
      if (form.certificateOnly && form.certificateBatch) { const parsed = certificateBatchSchema.safeParse(form.certificateBatch); if (!parsed.success) { setMsg(parsed.error.issues[0]?.message ?? "Please check the dates."); return false; } }
      if (!form.id && paperCall && !papers.deadline) { setMsg("Please choose the last date for abstracts (paper submission)."); return false; }
      for (const fn of [...extraSave.current]) { const err = await fn(); if (err) { setMsg(err); return false; } }
      if (form.videoTeaserUrl && parseVideoUrl(form.videoTeaserUrl)?.kind === "invalid") { setMsg("Please fix or clear the teaser video link."); return false; }
      if (online && form.meetingUrl.trim() && !meetingLink(form.meetingUrl)) { setMsg("Please check the meeting link. Paste only the link, starting with https://"); return false; }
      if (online && form.recordingUrl.trim() && !meetingLink(form.recordingUrl)) { setMsg("Please check the recording link. Paste a valid https:// link."); return false; }
      const r = await save({ data: { ...form, meetingUrl: online ? form.meetingUrl.trim() || null : null, joinNote: online ? form.joinNote.trim() || null : null, recordingUrl: online ? form.recordingUrl.trim() || null : null, startDate: istToIso(form.startDate), endDate: istToIso(form.endDate), timezone: "Asia/Kolkata", venueName: form.venueName || null, heroImageUrl: form.heroImageUrl || null, rules: form.rules || null, videoTeaserUrl: form.videoTeaserUrl || null, speakers: form.speakers.filter((s) => s.name.trim()).map((s) => ({ name: s.name, role: s.role, photo: s.photo ?? null, ...speakerDetails(s) })), schedule: form.schedule.filter((s) => s.time.trim() && s.title.trim()), partners: form.partners.filter((p) => p.name.trim()), feeTiers: form.feeTiers.filter((t) => t.name.trim()).map((t) => form.earlyBirdOn ? t : { ...t, earlyFee: null }), committee: form.committee.filter((g) => g.group.trim() || g.names.trim()), earlyFeeInr: form.earlyBirdOn && form.feeTiers.length === 0 ? form.earlyFeeInr : null, earlyBirdUntil: form.earlyBirdOn && form.earlyBirdUntil ? new Date(`${form.earlyBirdUntil}T23:59:59`).toISOString() : null, level: form.id ? null : wantLevel, groupMaxSize: clampGroupSize(form.groupMaxSize), groupLockAt: lockDayToIso(form.groupLockDay) } });
      if (r.ok) { const isNew = !form.id;
        if (r.linkFailed) toast.error("The event is saved, but the online settings were not. Please save it again in Settings.");
        if (isNew && paperCall) { try { await savePapers({ data: { eventId: r.id, enabled: true, deadline: new Date(`${papers.deadline}T23:59:59+05:30`).toISOString(), tracks: papers.tracks.split("\n").map((t) => t.trim().slice(0, 120)).filter(Boolean).slice(0, 30), wordLimit: Math.min(1000, Math.max(100, papers.wordLimit)), allowAiUpload: false } }); } catch { toast.error("The event is saved, but paper settings were not. Please set them again in Settings."); } }
        if (isNew) setPapers(noPapers);
        setPaperIntake(null); setMsg(r.feesUpdated ? `Saved. ${r.feesUpdated} unpaid attendee${r.feesUpdated === 1 ? "" : "s"} will now pay the new fee.` : "Saved."); void qc.invalidateQueries({ queryKey: ["roster"] }); void qc.invalidateQueries({ queryKey: ["event-report"] }); set("id", r.id); setSavedAs(JSON.stringify({ ...form, id: r.id })); void qc.invalidateQueries({ queryKey: ["org-overview"] }); void qc.invalidateQueries({ queryKey: ["staff-events"] }); void qc.invalidateQueries({ queryKey: ["template", r.id], refetchType: "none" }); if (isNew && !embedded) { await qc.invalidateQueries({ queryKey: ["event-editor"] }); void navigate({ to: "/admin/hub/$eventId", params: { eventId: r.id } }); return true; } await qc.invalidateQueries({ queryKey: ["event-editor"] }); return true; }
      setMsg(r.message); return false;
    } catch (e) { setMsg(e instanceof Error && e.message.length < 200 ? "Please check the fields: dates, web address and links must be valid." : "Could not save."); return false; } finally { setBusy(false); }
  }

  function aiContext(kind: "description" | "rules" | "invite"): string {
    if (!form) return "";
    const org = data?.organizations.find((o) => o.id === form.organizationId)?.name;
    const fmt = { in_person: "In person", virtual: "Online", hybrid: "Hybrid (in person + online)" }[form.eventType];
    const when = form.startDate ? eventWhen(istToIso(form.startDate), form.endDate ? istToIso(form.endDate) : null) : "";
    const speakers = form.speakers.filter((s) => s.name.trim()).map((s) => s.role ? `${s.name} (${s.role})` : s.name).join(", ");
    const sessions = form.schedule.filter((s) => s.title.trim()).map((s) => `${s.time} ${s.title}`.trim()).join("; ");
    const lines = [
      form.title && `Event: ${form.title}${org ? ` by ${org}` : ""}`,
      `Format: ${fmt}`,
      form.venueName && form.eventType !== "virtual" && `Venue: ${form.venueName}`,
      when && `Dates: ${when}`,
      speakers && `Speakers: ${speakers}`,
      kind !== "rules" && sessions && `Sessions: ${sessions}`,
      kind === "rules" && `Include: ${form.eventType === "virtual" ? "joining on time, muting, camera etiquette" : "carrying the QR entry pass, arriving early, venue decorum"}${form.eventType === "hybrid" ? ", online etiquette" : ""}, attendance needed for certificate`,
      kind === "invite" && "Call to action: register early, get a QR entry pass and digital certificate",
      kind !== "rules" && flyerNotes && `From flyer: ${flyerNotes}`,
    ].filter(Boolean);
    return lines.join("\n");
  }

  function applyFlyer(x: FlyerEvent, pictures: Record<string, string> = {}) {
    if (Object.keys(pictures).length) setCoverPreview((m) => ({ ...m, ...pictures }));
    if (x.highlights) setFlyerNotes(x.highlights);
    if (x.papers) { const xp = x.papers; setPaperIntake(xp); setPapers((p) => ({ enabled: true, deadline: p.deadline || xp.deadline, tracks: p.tracks.trim() ? p.tracks : xp.tracks.join("\n"), wordLimit: p.enabled ? p.wordLimit : xp.wordLimit ?? p.wordLimit })); }
    // Only empty fields are filled; anything the organizer already typed stays.
    setForm((f) => {
      if (!f) return f;
      const pickStr = (cur: string, v: string) => (cur.trim() ? cur : v);
      const title = pickStr(f.title, x.title);
      const fillFees = !f.isPaid && f.feeTiers.length === 0 && x.feeTiers.length > 0;
      const one = x.feeTiers.length === 1 ? x.feeTiers[0] : undefined;
      const early = fillFees && !!x.earlyBirdUntil && x.feeTiers.some((t) => t.earlyFee !== null);
      return {
        ...f, title, slug: f.id || f.slug ? f.slug : slugify(title),
        eventType: x.eventType ?? f.eventType,
        startDate: pickStr(f.startDate, x.startDate), endDate: pickStr(f.endDate, x.endDate),
        venueName: pickStr(f.venueName, x.venueName), rules: pickStr(f.rules, x.rules),
        descriptions: x.description && langs.includes("en") && !f.descriptions["en"]?.trim() ? { ...f.descriptions, en: x.description } : f.descriptions,
        speakers: f.speakers.some((s) => s.name.trim()) ? f.speakers : x.speakers,
        schedule: f.schedule.some((s) => s.title.trim()) ? f.schedule : x.schedule,
        committee: f.committee.some((g) => g.names.trim()) ? f.committee : x.committee.length ? x.committee : f.committee,
        partners: f.partners.some((p) => p.name.trim()) ? f.partners : x.partners.length ? x.partners : f.partners,
        allowPapers: f.allowPapers || !!x.papers, hasAwards: f.hasAwards || x.hasAwards,
        ...(fillFees ? { isPaid: true, feeInr: one ? one.fee : f.feeInr, feeTiers: one ? [] : x.feeTiers, earlyBirdOn: early, earlyBirdUntil: early ? x.earlyBirdUntil : "", earlyFeeInr: one && early ? one.earlyFee : null } : {}),
      };
    });
  }

  const currentOrg = data?.organizations.find((o) => o.id === form?.organizationId);
  // What the next full event of this organization uses and unlocks (same rule the server applies on save).
  const planNext = (wanted: EventLevel | null) => currentOrg ? planFullEvent(currentOrg.tier, (data?.events ?? []).filter((e) => e.organization_id === currentOrg.id && !e.certificate_only).length, { standard: currentOrg.standardPasses, conference: currentOrg.conferencePasses }, wanted) : null;
  const nextFull = planNext(wantLevel);
  const otherLevel: EventLevel = nextFull?.level === "conference_pro" ? "standard" : "conference_pro";
  const other = planNext(otherLevel);
  const canSwitchLevel = nextFull?.cost !== "included" && !!other && other.cost !== "blocked" && other.level === otherLevel;
  // A new event may open its paper call only when it will be Conference Pro.
  const paperCall = papers.enabled && nextFull?.level === "conference_pro";
  const langs = currentOrg?.languages ?? data?.platformLanguages ?? ["en", "hi"];
  const canEditLangs = roles.includes("platform_admin") || roles.includes("org_admin");
  if (isLoading) return <div className="grid min-h-64 place-items-center"><LoaderCircle className="animate-spin text-primary" /></div>;
  if (embedded && eventId && eventId !== "new" && !form) return <p className="rounded-2xl border bg-card p-4 text-sm text-muted-foreground">{refetched && data && !data.events.some((x) => x.id === eventId) ? "This event's settings could not be loaded. Please refresh the page." : "Loading event settings…"}</p>;
  if (!data || data.organizations.length === 0) return <main className="p-6 md:p-8"><PageTitle>Events</PageTitle><p className="mt-3 text-muted-foreground">Only organization admins and event managers can edit events.</p></main>;

  return <main ref={pageRef} className={embedded ? "" : "mx-auto max-w-5xl overflow-x-clip p-4 pb-24 md:p-8"}>
    {!embedded && <PageTitle>{form?.id || startComplete ? "Event settings" : "Create event"}</PageTitle>}
    {plans && currentOrg && <UpgradeDialog prefer={form && !form.id && !form.certificateOnly && nextFull?.cost !== "blocked" ? "conference_pro_pass" : "pay_per_event"} org={{ id: currentOrg.id, name: currentOrg.name, tier: currentOrg.tier }} onClose={() => { setPlans(false); void qc.invalidateQueries({ queryKey: ["event-editor"] }); }} />}
    {form && !form.id && <div hidden={startComplete} className="mt-5">
        <EventStart key={form.organizationId} fullBlocked={currentOrg ? !currentOrg.fullEventAllowed : false} onUpgrade={() => setPlans(true)} onBatch={createBatch} completed={startComplete} onContinue={continueToSettings} organizationId={form.organizationId} events={data.events.filter((e) => e.organization_id === form.organizationId)} onExtract={applyFlyer} onBusy={setPlanning} onCopy={(id) => pick(id, true)} onPlan={(event, descriptions, titleSuggested) => {
        // An AI name nobody has edited gives way to the new plan; a typed one always stays.
        const replace = !form.id && !!aiTitle && form.title === aiTitle;
        if (replace) setForm((f) => f && { ...f, title: "", slug: f.slug === slugify(aiTitle) ? "" : f.slug });
        if (replace || !form.title.trim()) setAiTitle(titleSuggested ? event.title : "");
        applyFlyer(event);
        setForm((f) => f && { ...f, descriptions: { ...descriptions, ...Object.fromEntries(Object.entries(f.descriptions).filter(([, v]) => v.trim())) } });
      }} />
    </div>}
    {form && (form.id || startComplete) && <PaperIntakeCtx.Provider value={paperIntake}><ExtraSaveCtx.Provider value={extraSave}><form ref={formRef} onSubmit={(e) => { e.preventDefault(); void saveForm(); }} onInvalidCapture={(e) => (e.target as HTMLElement).closest("details")?.setAttribute("open", "")} className={`${embedded ? "space-y-4" : "mt-6 space-y-4"} ${!form.id ? "event-settings-enter" : ""}`}>
      <div className="flex flex-wrap items-center justify-end gap-1">{!form.id && <Button type="button" variant="ghost" size="sm" className="mr-auto" disabled={planning || busy} onClick={() => setStartComplete(false)}><ArrowLeft />Back</Button>}<Button type="button" variant="ghost" size="sm" onClick={() => formRef.current?.querySelectorAll("details").forEach((d) => (d.open = true))}>Open all</Button><Button type="button" variant="ghost" size="sm" onClick={() => formRef.current?.querySelectorAll("details").forEach((d) => (d.open = false))}>Close all</Button></div>
      <div data-row={form.eventType !== "virtual" && !form.venueName.trim() ? "details" : undefined} className="scroll-mt-24"><Fold title="Basic information" badge={[form.startDate ? new Date(form.startDate).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "", form.venueName].filter(Boolean).join(" · ") || (form.title ? "Filled" : "Empty")}><div className="grid gap-4 sm:grid-cols-2">
        {form.certificateOnly ? <div className="sm:col-span-2"><CertificateBatchFields title={form.title} value={form.certificateBatch ?? { purpose: "participation", issueDate: form.startDate.slice(0, 10), validUntil: null }} onTitle={(title) => set("title", title)} onChange={(details) => setForm((f) => f && { ...f, certificateBatch: details, ...(details.issueDate ? batchDates(details.issueDate) : {}) })} /></div> : <Field label="Event title"><Input required value={form.title} onChange={(e) => { setAiTitle(""); set("title", e.target.value); if (!form.id) set("slug", slugify(e.target.value)); }} />{!form.id && !!aiTitle && form.title === aiTitle && <span role="status" className="block text-xs font-normal text-muted-foreground">Suggested by AI. This name appears on the event page and certificates, so change it if needed.</span>}</Field>}
        {!form.certificateOnly && <Field label="Web address (after /events/)"><Input required value={form.slug} onChange={(e) => set("slug", slugify(e.target.value))} /></Field>}
        <Field label="Organization"><Select value={form.organizationId} onValueChange={(v) => set("organizationId", v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{data.organizations.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent></Select></Field>
        {!form.certificateOnly && <><Field label="Format"><Select value={form.eventType} onValueChange={(v) => set("eventType", v as Form["eventType"])}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="in_person">In person</SelectItem><SelectItem value="virtual">Online</SelectItem><SelectItem value="hybrid">Hybrid</SelectItem></SelectContent></Select></Field>
        <WhenField label="Starts (IST)" name="Start" value={form.startDate} usual="10:00" onChange={(v) => setForm((f) => f && { ...f, startDate: v, endDate: f.endDate || (v ? `${v.slice(0, 10)}T17:00` : "") })} />
        <WhenField label="Ends (IST)" name="End" value={form.endDate} usual="17:00" onChange={(v) => set("endDate", v)} />
        <p className="text-xs text-muted-foreground sm:col-span-2">All times are Indian time (IST), wherever you are.</p>
        {form.startDate && form.startDate === form.endDate && <p role="alert" className="text-xs font-medium text-destructive sm:col-span-2">The start and end are the same. Please check the end date and time.</p>}
        <Field label={form.eventType === "virtual" ? "Venue (optional)" : "Venue"}><Input value={form.venueName} onChange={(e) => set("venueName", e.target.value)} /></Field>
        </>}
      </div></Fold></div>
      {!form.certificateOnly && isOnlineEvent(form.eventType) && <div data-row={form.eventType === "virtual" && !form.meetingUrl.trim() ? "details" : undefined} className="scroll-mt-24"><Fold title="Online settings" defaultOpen badge={[form.meetingUrl.trim() ? "Link added" : "Link missing", form.recordingUrl.trim() ? "Recording added" : ""].filter(Boolean).join(" · ")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Meeting link"><Input inputMode="url" maxLength={500} placeholder="Zoom, Google Meet, Teams or YouTube Live link" value={form.meetingUrl} onChange={(e) => set("meetingUrl", e.target.value)} /></Field>
          <Field label="Joining note (optional)"><Input maxLength={300} placeholder="For example: passcode, or join 10 minutes early" value={form.joinNote} onChange={(e) => set("joinNote", e.target.value)} /></Field>
          <p className="text-xs text-muted-foreground sm:col-span-2">Only registered people whose fee is clear can use this link, from My account. It opens {JOIN_OPENS_MINUTES} minutes before the start, and joining marks them present. It never shows on the public page.</p>
          <Field label="Recording link (optional)"><Input inputMode="url" maxLength={500} placeholder="Paste the recording link after the event" value={form.recordingUrl} onChange={(e) => set("recordingUrl", e.target.value)} /></Field>
          <p className="text-xs text-muted-foreground sm:col-span-2">After the event ends, all registered people whose fee is clear can watch from My account, even if they missed the live session. Watching does not mark attendance. This link never shows on the public page.</p>
        </div>
      </Fold></div>}
      {!form.certificateOnly && <><Fold title="Cover picture" badge={form.heroImageUrl ? "Custom picture" : "Default"}><CoverImageStudio key={form.id ?? "new"} organizationId={form.organizationId} value={form.heroImageUrl} previewUrl={coverPreview[form.heroImageUrl] ?? data.coverUrls?.[form.heroImageUrl]} details={aiContext("description")} fit={form.coverFit} onFit={(v) => set("coverFit", v)} onChange={(ref, url) => { setForm((f) => f && { ...f, heroImageUrl: ref, coverFit: null }); if (url) setCoverPreview((m) => ({ ...m, [ref]: url })); }} /></Fold>
      <div data-row={Object.values(form.descriptions).some((v) => v?.trim()) ? undefined : "details"} className="scroll-mt-24"><Fold title="Description, rules and video" badge={Object.values(form.descriptions).some((v) => v?.trim()) ? "Written" : "Empty"}><div className="flex flex-wrap items-center justify-end gap-2"><AiWriter kind="description" context={aiContext("description")} label={`AI write (${langs.length} language${langs.length > 1 ? "s" : ""})`} languages={langs} eventTitle={form.title} organizationId={form.organizationId} onApply={(r) => setForm((f) => f && { ...f, descriptions: { ...f.descriptions, ...Object.fromEntries(Object.entries(r.descriptions ?? {}).filter(([, v]) => v)) } })} /><AiWriter kind="invite" context={aiContext("invite")} label="WhatsApp invite" eventTitle={form.title} organizationId={form.organizationId} /></div>
        <OrgLanguages org={currentOrg} platformLanguages={data.platformLanguages ?? ["en", "hi"]} canEdit={canEditLangs} />
        <Tabs key={langs.join()} defaultValue={langs[0] ?? "en"} className="mt-3"><TabsList>{langs.map((c) => <TabsTrigger key={c} value={c}>{langInfo(c).native}</TabsTrigger>)}</TabsList>
          {langs.map((c) => <TabsContent key={c} value={c}><Textarea lang={c} dir={langInfo(c).rtl ? "rtl" : "ltr"} rows={6} value={form.descriptions[c] ?? ""} onChange={(e) => set("descriptions", { ...form.descriptions, [c]: e.target.value })} /></TabsContent>)}
        </Tabs>
        <div className="mt-4"><div className="mb-1 flex justify-end"><AiWriter kind="rules" context={aiContext("rules")} label="AI rules" eventTitle={form.title} organizationId={form.organizationId} onApply={(r) => set("rules", r.text)} /></div><Field label="Rules and guidelines"><Textarea rows={3} value={form.rules} onChange={(e) => set("rules", e.target.value)} /></Field></div>
        <div className="mt-4"><Field label="Teaser video"><TeaserVideoField value={form.videoTeaserUrl} onChange={(v) => set("videoTeaserUrl", v)} /></Field></div>
      </Fold></div>
      <Fold title="Organizing team" badge={form.committee.filter((c) => c.group.trim() || c.names.trim()).length ? `${form.committee.filter((c) => c.group.trim() || c.names.trim()).length} groups` : "None"}><div className="space-y-3"><p className="text-xs text-muted-foreground">Add groups like Patrons, Advisory Committee, Convener. These also fill the souvenir book automatically.</p>
        <p className="text-xs text-muted-foreground">These names appear on your event page. They do not get access to Utsara. To give someone access, <Link to="/admin/team" target="_blank" className="font-medium text-primary underline">open the team page</Link>.</p>
        {form.committee.map((c, i) => <div key={i} className="grid gap-2 sm:grid-cols-[200px_1fr_auto]"><Input placeholder="Group (e.g. Patrons)" value={c.group} onChange={(e) => set("committee", form.committee.map((x, j) => (j === i ? { ...x, group: e.target.value } : x)))} />
          <Textarea rows={3} placeholder={"One name per line, e.g.\nDr. A. Sharma, Principal"} value={c.names} onChange={(e) => set("committee", form.committee.map((x, j) => (j === i ? { ...x, names: e.target.value } : x)))} />
          <Button type="button" size="icon" variant="ghost" aria-label="Remove group" onClick={() => set("committee", form.committee.filter((_, j) => j !== i))}><Trash2 /></Button></div>)}
        {form.committee.length < 15 && <Button type="button" size="sm" variant="outline" onClick={() => set("committee", [...form.committee, { group: "", names: "" }])}><Plus />Add group</Button>}
      </div></Fold>
      <SpeakersEditor organizationId={form.organizationId} items={form.speakers} urls={{ ...data.coverUrls, ...coverPreview }} onUrl={(ref, url) => setCoverPreview((m) => ({ ...m, [ref]: url }))} onChange={(v) => set("speakers", v)} /></>}
      <PartnersEditor organizationId={form.organizationId} items={form.partners} urls={{ ...data.coverUrls, ...coverPreview }} onUrl={(ref, url) => setCoverPreview((m) => ({ ...m, [ref]: url }))} onChange={(v) => set("partners", v)} />
      {afterPartners}
      {!form.certificateOnly && <><div data-row="program"><ListEditor title="Schedule" items={form.schedule} keys={["time", "title"]} labels={["Time (IST)", "Session"]} unit="sessions" row="schedule" warn={(it) => scheduleGap(it as Slot) ? scheduleGap(it as Slot) : outsideEvent(it["time"] ?? "", form.startDate, form.endDate) ? "This time is outside the event's start and end. Please check it." : null} onChange={(v) => set("schedule", v as Slot[])} /></div>
      <Fold title="Registration fee" badge={!form.isPaid ? "Free" : form.feeTiers.length ? `Paid · ${form.feeTiers.length} categories` : `₹${form.feeInr || 0}`}>
        <p className="text-sm text-muted-foreground">Keep it free, or set a fee. Certificates and entry passes unlock only after the fee is received.</p>
        {(form.isCompleted || (form.endDate && new Date(form.endDate).getTime() < Date.now())) && <p role="status" className="mt-3 rounded-2xl border border-primary/40 bg-primary/10 p-3 text-sm">This event has ended. If you change the fee, everyone who has not paid yet will be asked the new amount. People who already paid keep their record.</p>}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Toggle label="This is a paid event" checked={form.isPaid} onChange={(v) => set("isPaid", v)} />
          {form.isPaid && form.feeTiers.length === 0 && <Field label="Fee per person (₹)"><Input type="number" min={0} max={100000} value={form.feeInr || ""} onChange={(e) => set("feeInr", Math.max(0, Math.floor(Number(e.target.value) || 0)))} /></Field>}
        </div>
        {form.isPaid && <div className="mt-4 space-y-3">
          <FeeTiersEditor tiers={form.feeTiers} showEarly={form.earlyBirdOn} onChange={(v) => set("feeTiers", v)} />
          {(form.earlyBirdOn || !(form.isCompleted || (!!form.endDate && new Date(form.endDate).getTime() < Date.now()))) && <Toggle label="Offer an early-bird discount" checked={form.earlyBirdOn} onChange={(v) => setForm((f) => f && { ...f, earlyBirdOn: v, ...(v ? {} : { earlyBirdUntil: "" }) })} />}
          {form.feeTiers.length === 0 && form.earlyBirdOn && <Field label="Early-bird fee per person (₹)"><Input type="number" min={0} max={100000} value={form.earlyFeeInr ?? ""} onChange={(e) => set("earlyFeeInr", e.target.value === "" ? null : Math.max(0, Math.floor(Number(e.target.value) || 0)))} />{form.earlyFeeInr != null && form.earlyFeeInr >= form.feeInr && <span role="alert" className="block text-xs font-medium text-destructive">The early-bird fee should be less than the regular fee.</span>}</Field>}
          {form.earlyBirdOn && <Field label="Early-bird last date"><div className="flex gap-2"><Input type="date" value={form.earlyBirdUntil} onChange={(e) => set("earlyBirdUntil", e.target.value)} />{form.earlyBirdUntil && <Button type="button" variant="outline" onClick={() => set("earlyBirdUntil", "")}>✕ Clear</Button>}</div><span className="block text-xs font-normal text-muted-foreground">Till this date the early-bird fee applies. After it, the regular fee starts on its own.</span>{(() => { const w = earlyBirdWarning({ earlyBirdDate: form.earlyBirdUntil, eventStart: form.startDate, eventEnded: form.isCompleted || (!!form.endDate && new Date(form.endDate).getTime() < Date.now()) }); return w ? <span role="alert" className="block text-xs font-medium text-destructive">{w}</span> : null; })()}</Field>}
          <OnlineChargeChoice value={form.feePaidBy} onChange={(v) => set("feePaidBy", v)} rates={ratesFor(data.events.find((e) => e.id === form.id)?.event_payout_settings, { default_gateway_fee_percent: data.defaultRates.gateway, default_platform_fee_percent: data.defaultRates.platform })}
            fees={form.feeTiers.length ? form.feeTiers.flatMap((t) => [{ name: t.name || "Category", fee: t.fee }, ...(form.earlyBirdOn && t.earlyFee ? [{ name: `${t.name || "Category"} (early-bird)`, fee: t.earlyFee }] : [])])
              : [{ name: "Registration fee", fee: form.feeInr }, ...(form.earlyBirdOn && form.earlyFeeInr ? [{ name: "Early-bird fee", fee: form.earlyFeeInr }] : [])]} />
          <Toggle label="Allow paying at the venue desk (cash or UPI)" checked={form.allowSpotPayment} onChange={(v) => set("allowSpotPayment", v)} />
        </div>}
      </Fold>
      <Fold title="Group formation (optional)" badge={form.groupsEnabled ? `Up to ${form.groupMaxSize || GROUP_SIZE.usual} people` : "Off"}>
        <p className="text-sm text-muted-foreground">For team events like a hackathon or a match. Everyone still registers one by one, then makes a group and invites others on WhatsApp.</p>
        <div className="mt-4 space-y-3">
          <Toggle label="Allow group formation" checked={form.groupsEnabled} onChange={(v) => set("groupsEnabled", v)} />
          {form.groupsEnabled && <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Most people in one group"><Input type="number" min={GROUP_SIZE.min} max={GROUP_SIZE.max} required value={form.groupMaxSize || ""} onChange={(e) => set("groupMaxSize", Math.floor(Number(e.target.value) || 0))} /></Field>
              <Field label="Last date to change groups (optional)"><Input type="date" value={form.groupLockDay} onChange={(e) => set("groupLockDay", e.target.value)} /></Field>
            </div>
            <Toggle label="People can leave or change their group" checked={form.groupSwitchAllowed} onChange={(v) => set("groupSwitchAllowed", v)} />
            <p className="text-xs text-muted-foreground">{form.isPaid ? "A person can make or join a group only after their fee is paid. " : ""}You can always change groups yourself under People. Choose how the group prints under Certificates.</p>
          </>}
        </div>
      </Fold></>}
      <Fold title="Special certificates (optional)" badge={form.allowPapers || form.hasAwards ? "On" : "Off"}>
        <p className="text-sm text-muted-foreground">Leave these off for a simple event. Everyone gets a participation certificate by default.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><Toggle label="Participants can add their paper / poster title" checked={form.allowPapers} onChange={(v) => set("allowPapers", v)} />
            <p className="mt-1 px-1 text-xs text-muted-foreground">A presenter's certificate says they presented, with the paper or poster title. Choose the Presenter role and add the title under People.</p></div>
          <div><Toggle label="This event has competitions or prizes" checked={form.hasAwards} onChange={(v) => set("hasAwards", v)} />
            <p className="mt-1 px-1 text-xs text-muted-foreground">A winner's certificate names their prize, for example "1st Prize in Debate". Choose the Winner role and add the prize under People.</p></div>
        </div>
      </Fold>
      {!form.id && nextFull?.level === "conference_pro" && <Fold title="Paper submission" badge={papers.enabled ? (papers.deadline ? `Till ${new Date(`${papers.deadline}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : "On") : "Off"}>
        <p className="text-sm text-muted-foreground">Turn on only if authors should send abstracts for this event.</p>
        <div className="mt-4 space-y-3">
          <Toggle label="Accept abstracts for this event" checked={papers.enabled} onChange={(v) => setPapers((p) => ({ ...p, enabled: v }))} />
          {papers.enabled && <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Last date *"><Input type="date" value={papers.deadline} onChange={(e) => setPapers((p) => ({ ...p, deadline: e.target.value }))} />{!papers.deadline && <span role="alert" className="block text-xs font-medium text-destructive">Please choose the last date for abstracts.</span>}</Field>
              <Field label="Word limit"><Input type="number" min={100} max={1000} value={papers.wordLimit} onChange={(e) => setPapers((p) => ({ ...p, wordLimit: Number(e.target.value) || 300 }))} /></Field>
            </div>
            <Field label="Themes (one per line, optional)"><Textarea rows={4} value={papers.tracks} onChange={(e) => setPapers((p) => ({ ...p, tracks: e.target.value }))} placeholder={"Physics\nEnvironment\nInformation Technology"} /></Field>
          </>}
        </div>
      </Fold>}
      {!form.id && !form.certificateOnly && nextFull && <div className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3 text-sm">
        <p className="min-w-0 flex-1"><span className="font-semibold">{LEVEL_LABEL[nextFull.level]} event</span><span className="text-muted-foreground"> · {nextFull.cost === "included" ? "Included in your plan, with papers and souvenir book." : nextFull.cost === "blocked" ? `You have no ${PASS_LABEL[nextFull.level]} left.` : `${nextFull.cost === "pilot" ? "Your free pilot event." : `Uses 1 ${PASS_LABEL[nextFull.level]}.`} ${nextFull.level === "conference_pro" ? "Papers and souvenir book included." : "Papers and souvenir book can be added later by upgrading."}`}</span></p>
        {canSwitchLevel ? <Button type="button" variant="outline" size="sm" onClick={() => setWantLevel(otherLevel)}>Use {LEVEL_LABEL[otherLevel]}</Button>
          : nextFull.cost !== "included" && (nextFull.level === "standard" || nextFull.cost === "blocked") && <Button type="button" variant="outline" size="sm" onClick={() => setPlans(true)}>{nextFull.cost === "blocked" ? "Buy pass" : "Need papers?"}</Button>}
      </div>}
      {form.id ? (typeof extraSection === "function" ? extraSection(form.id) : extraSection) : null}
      <div data-row="status"><Fold title={form.certificateOnly ? "Status" : "Event status & controls"} badge={form.isCompleted ? "Completed" : form.certificateOnly ? "Private" : form.isPublished ? (form.isRegistrationOpen ? "Live · Open" : "Live · Closed") : "Draft"}>
        {form.certificateOnly ? <div className="flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 flex-1 text-sm text-muted-foreground">Certificate Lite — there is no public page or sign-up.</p>
          {form.id && <Button type="button" variant="outline" size="sm" disabled={turning} onClick={() => currentOrg?.fullEventCost === "blocked" ? setPlans(true) : setTurnAsk(true)}>Turn into full event</Button>}
          <AlertDialog open={turnAsk} onOpenChange={(o) => { if (!turning) setTurnAsk(o); }}><AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Turn into a full event?</AlertDialogTitle>
              <AlertDialogDescription>You get a public page, online sign-up, fees and the other event tools. Names and certificates already here stay as they are. It starts as a draft, and it cannot be changed back. {currentOrg?.fullEventCost === "pass" ? `This uses 1 ${PASS_LABEL[nextFull?.level ?? "standard"]}.` : currentOrg?.fullEventCost === "pilot" ? "This uses your one free pilot event (Standard)." : ""}</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel disabled={turning}>Keep as is</AlertDialogCancel><AlertDialogAction disabled={turning} onClick={(e) => { e.preventDefault(); void turnFull(); }}>{turning ? "Changing…" : "Turn into event"}</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent></AlertDialog></div> : <div className="grid gap-3 sm:grid-cols-2">
          <StatusToggle label="Visible to public" on={form.isPublished} onText="Anyone can see the event page" offText="Draft — only your team can see it" onChange={(v) => set("isPublished", v)} />
          <StatusToggle label="Registration open" on={form.isRegistrationOpen && !form.isCompleted} disabled={form.isCompleted} onText="People can register now" offText={form.isCompleted ? "Closed because the event is completed" : "New registrations are closed"} onChange={(v) => set("isRegistrationOpen", v)} />
        </div>}
        {form.id && <div className="mt-3 rounded-2xl border p-3 text-sm">
          {!form.isCompleted ? <div className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0"><span className="block font-medium">Complete event</span><span className="block text-xs text-muted-foreground">Closes registration and unlocks certificates.</span></span><Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => setConfirmDone(true)}><CheckCircle2 />Complete event</Button></div>
          : <div className="flex flex-wrap items-center gap-2"><span className="mr-auto inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 font-medium text-primary"><CheckCircle2 className="size-4" />Event completed</span>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void finish(true)}><MailCheck />Email remaining attendees</Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { if (window.confirm("Reopen this event? Then press Save event.")) { setForm((f) => f && { ...f, isCompleted: false }); setMsg("Event reopened — press Save event to keep this."); } }}>Reopen</Button></div>}
          {confirmDone && <div role="dialog" className="mt-3 space-y-2 rounded-2xl border border-primary/40 bg-primary/5 p-3">
            <p className="font-medium">Complete this event?</p>
            <p className="text-muted-foreground">Registration will close and certificates will unlock for attendees.</p>
            <label className="flex items-center gap-2"><Checkbox checked={notify} onCheckedChange={(v) => setNotify(v === true)} />Email checked-in attendees that their certificate is ready</label>
            <div className="flex gap-2"><Button type="button" size="sm" disabled={busy} onClick={() => void finish(notify)}>Yes, complete event</Button><Button type="button" size="sm" variant="ghost" onClick={() => setConfirmDone(false)}>Cancel</Button></div>
          </div>}
        </div>}
      </Fold></div>
      <div className="sticky bottom-20 rounded-md border bg-card/95 p-2 shadow-lg backdrop-blur md:bottom-4">
        <div className="flex items-center gap-2">
          {form.id && !form.certificateOnly && (data?.events.find((e) => e.id === form.id)?.is_published
            ? <Button asChild variant="outline" size="sm"><Link to="/events/$slug" params={{ slug: form.slug }} target="_blank"><ExternalLink />View page</Link></Button>
            : unsaved ? <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void saveAndPreview()}><Eye />Save and preview</Button>
            : <Button asChild variant="outline" size="sm"><Link to="/preview/$eventId" params={{ eventId: form.id }} target="_blank"><Eye />Preview page</Link></Button>)}
          {form.id && !embedded && <Button asChild variant="outline" size="sm"><Link to="/admin/certificates" search={{ eventId: form.id }}><Award />Certificate</Link></Button>}
          <Button type="submit" disabled={busy || planning} className="ml-auto">{busy ? <LoaderCircle className="animate-spin" /> : <Save />}{form.certificateOnly ? "Save" : "Save event"}</Button>
        </div>
        {unsaved && !msg && !form.certificateOnly && data?.events.find((e) => e.id === form.id)?.is_published && <p className="mt-1 px-1 text-xs text-muted-foreground">You have unsaved changes. The page shows them after you save.</p>}
        {msg && <p className={`mt-1 px-1 text-sm ${msg.startsWith("Saved") ? "text-primary" : "text-destructive"}`}>{msg}</p>}
      </div>
    </form></ExtraSaveCtx.Provider></PaperIntakeCtx.Provider>}
  </main>;
}

/** Date and time side by side; picking a date fills the usual hour instead of the current time. */
function WhenField({ label, name, value, usual, onChange }: { label: string; name: string; value: string; usual: string; onChange: (v: string) => void }) {
  const date = value.slice(0, 10), time = value.slice(11, 16);
  return <div className="space-y-1.5 text-sm font-medium"><span>{label}</span><div className="flex gap-2">
    <Input required type="date" aria-label={`${name} date`} value={date} onChange={(e) => onChange(e.target.value ? `${e.target.value}T${time || usual}` : "")} />
    <Input required type="time" aria-label={`${name} time`} className="w-36 shrink-0" disabled={!date} value={time} onChange={(e) => { if (e.target.value) onChange(`${date}T${e.target.value}`); }} />
  </div></div>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="block space-y-1.5 text-sm font-medium"><span>{label}</span>{children}</label>; }
export { Fold } from "@/components/Fold";
function StatusToggle({ label, on, onText, offText, onChange, disabled }: { label: string; on: boolean; onText: string; offText: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <label className={`flex items-start justify-between gap-3 rounded-2xl border p-3 text-sm ${on ? "border-primary/50 bg-primary/10" : "bg-muted/50"}`}><span><span className="block font-medium">{label}</span><span className={`mt-0.5 block text-xs ${on ? "text-primary" : "text-muted-foreground"}`}>{on ? onText : offText}</span></span><Switch checked={on} disabled={disabled} onCheckedChange={onChange} /></label>;
}
function Toggle({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) { return <label className="flex items-center justify-between gap-3 rounded-2xl bg-muted/50 p-3 text-sm"><span>{label}</span><Switch checked={checked} disabled={disabled} onCheckedChange={onChange} /></label>; }
function ListEditor({ title, items, keys, labels, onChange, unit, row, warn }: { row: string; warn?: (item: Record<string, string>) => string | null; title: string; items: Record<string, string>[]; keys: [string, string]; labels: [string, string]; onChange: (v: Record<string, string>[]) => void; unit: string }) {
  const n = items.filter((x) => (x[keys[0]] ?? "").trim() || (x[keys[1]] ?? "").trim()).length;
  return <Fold title={title} badge={n ? `${n} ${unit}` : "None"}><div className="flex justify-end"><Button type="button" variant="outline" size="sm" onClick={() => onChange([...items, { [keys[0]]: "", [keys[1]]: "" }])}><Plus />Add</Button></div>
    <div className="mt-3 space-y-2">{items.length === 0 && <p className="text-sm text-muted-foreground">None yet — this section stays hidden on the event page.</p>}
      {items.map((it, i) => <div key={i} data-row={`${row}-${i}`}><div className="flex gap-2">{keys.map((k, j) => <Input key={k} placeholder={labels[j]} value={it[k] ?? ""} className={j === 0 ? "w-40 shrink-0" : ""} onChange={(e) => onChange(items.map((x, xi) => xi === i ? { ...x, [k]: e.target.value } : x))} />)}<Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => onChange(items.filter((_, xi) => xi !== i))}><Trash2 /></Button></div>{warn?.(it) && <p role="alert" className="mt-1 text-xs font-medium text-destructive">{warn(it)}</p>}</div>)}</div></Fold>;
}

type LangOrg = { id: string; name: string; customLanguages: string[] | null; languages: string[] };
function OrgLanguages({ org, platformLanguages, canEdit }: { org: LangOrg | undefined; platformLanguages: string[]; canEdit: boolean }) {
  const saveLangs = useServerFn(setOrganizationLanguages); const qc = useQueryClient();
  const [open, setOpen] = useState(false); const [useDefault, setUseDefault] = useState(true); const [pick, setPick] = useState<string[]>([]); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  useEffect(() => { setUseDefault(!org?.customLanguages); setPick((org?.customLanguages ?? platformLanguages).slice(0, 2)); setMsg(""); }, [org?.id, org?.customLanguages?.join()]);
  if (!org) return null;
  async function save() { if (!org) return; setBusy(true); setMsg("");
    try { const r = await saveLangs({ data: { organizationId: org.id, languages: useDefault ? null : pick } }); if (r.ok) { setMsg("Languages saved."); setOpen(false); await qc.invalidateQueries({ queryKey: ["event-editor"] }); } else setMsg(r.message); }
    catch { setMsg("Languages could not be saved."); } finally { setBusy(false); } }
  return <div className="mt-2 text-xs text-muted-foreground"><span>Languages for {org.name}: {(org.languages ?? platformLanguages).map((c) => langInfo(c).name).join(", ")}{org.customLanguages ? "" : " (platform default)"}</span>
    {canEdit && !open && <Button type="button" variant="link" size="sm" className="h-auto px-2 text-xs" onClick={() => setOpen(true)}>Change</Button>}{msg && <span className="ml-2">{msg}</span>}
    {open && <div className="mt-2 space-y-3 rounded-2xl border bg-muted/40 p-3"><label className="flex items-center gap-2 text-sm text-foreground"><Switch checked={useDefault} onCheckedChange={setUseDefault} />Use platform defaults ({platformLanguages.map((c) => langInfo(c).name).join(", ")})</label>
      {!useDefault && <LangPickers value={pick} onChange={setPick} />}
      <div className="flex gap-2"><Button type="button" size="sm" disabled={busy || (!useDefault && !pick.length)} onClick={() => void save()}>{busy ? <LoaderCircle className="animate-spin" /> : <Save />}Save languages</Button><Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div></div>}</div>;
}

function SpeakersEditor({ organizationId, items, urls, onUrl, onChange }: { organizationId: string; items: Speaker[]; urls: Record<string, string>; onUrl: (ref: string, url: string) => void; onChange: (v: Speaker[]) => void }) {
  const upload = useServerFn(uploadPartnerLogo); const [busy, setBusy] = useState<number | null>(null); const [msg, setMsg] = useState("");
  const update = (i: number, p: Partial<Speaker>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const n = items.filter((x) => x.name.trim() || x.role.trim()).length;
  async function onFile(i: number, f: File) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return setMsg("Use a PNG, JPG or WebP photo.");
    if (f.size > 2 * 1024 * 1024) return setMsg("Photos must be under 2 MB.");
    setBusy(i); setMsg("");
    try {
      const base64 = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(f); });
      const r = await upload({ data: { organizationId, kind: "speaker", contentType: f.type as "image/png", base64 } });
      if (!r.ok) return setMsg(r.message);
      onUrl(r.ref, r.url); update(i, { photo: r.ref });
    } catch { setMsg("The photo could not be uploaded."); } finally { setBusy(null); }
  }
  return <Fold title="Speakers" badge={n ? `${n} speakers` : "None"}>
    <div className="flex items-center"><p className="mr-auto text-xs text-muted-foreground">Tap the circle to add a photo.</p>
      <Button type="button" variant="outline" size="sm" disabled={items.length >= 50} onClick={() => onChange([...items, { name: "", role: "", photo: null }])}><Plus />Add</Button></div>
    <div className="mt-3 space-y-2">{items.length === 0 && <p className="text-sm text-muted-foreground">None yet — this section stays hidden on the event page.</p>}
      {items.map((sp, i) => { const url = sp.photo ? urls[sp.photo] : undefined; return <div key={i} data-row={`speaker-${i}`}><div className="flex items-center gap-2">
        <label className="grid size-11 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full border border-dashed bg-background" title="Add photo">
          {busy === i ? <LoaderCircle className="size-4 animate-spin" /> : url ? <img src={url} alt={`${sp.name} photo`} className="size-full object-cover" /> : <ImagePlus className="size-4 text-muted-foreground" />}
          <input type="file" accept="image/png,image/jpeg,image/webp" aria-label={`Photo of ${sp.name || "speaker"}`} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(i, f); e.target.value = ""; }} /></label>
        <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]"><Input placeholder="Name" value={sp.name} onChange={(e) => update(i, { name: e.target.value })} /><Input placeholder="Role" value={sp.role} onChange={(e) => update(i, { role: e.target.value })} /></div>
        <Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 /></Button>
      </div>
        <details className="ml-[3.25rem] mt-1 text-sm" open={Boolean(sp.linkedin && !linkedinUrl(sp.linkedin)) || undefined}><summary className="cursor-pointer text-xs text-muted-foreground">More details (optional)</summary>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <Input placeholder="Organisation" aria-label="Organisation" maxLength={160} value={sp.organization ?? ""} onChange={(e) => update(i, { organization: e.target.value })} />
            <Input placeholder="Session title" aria-label="Session title" maxLength={200} value={sp.session ?? ""} onChange={(e) => update(i, { session: e.target.value })} />
            <Input className="sm:col-span-2" inputMode="url" placeholder="LinkedIn link (https://www.linkedin.com/in/…)" aria-label="LinkedIn link" maxLength={300} value={sp.linkedin ?? ""} onChange={(e) => update(i, { linkedin: e.target.value })} />
            <Textarea className="sm:col-span-2" rows={3} placeholder="Short bio" aria-label="Short bio" maxLength={BIO_MAX} value={sp.bio ?? ""} onChange={(e) => update(i, { bio: e.target.value })} />
          </div></details>{speakerGap(sp) && <p role="alert" className="mt-1 text-xs font-medium text-destructive">{speakerGap(sp)}</p>}</div>; })}</div>
    {msg && <p className="mt-2 text-sm text-destructive">{msg}</p>}
  </Fold>;
}

const PARTNER_ROLES = ["Co-host", "Sponsor", "Knowledge partner", "Supported by"];
function PartnersEditor({ organizationId, items, urls, onUrl, onChange }: { organizationId: string; items: Partner[]; urls: Record<string, string>; onUrl: (ref: string, url: string) => void; onChange: (v: Partner[]) => void }) {
  const upload = useServerFn(uploadPartnerLogo); const [busy, setBusy] = useState<number | null>(null); const [msg, setMsg] = useState("");
  const update = (i: number, p: Partial<Partner>) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  async function onFile(i: number, f: File) {
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return setMsg("Use a PNG, JPG or WebP logo (PNG with a clear background looks best).");
    if (f.size > 2 * 1024 * 1024) return setMsg("Logos must be under 2 MB.");
    setBusy(i); setMsg("");
    try {
      const base64 = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] ?? ""); r.onerror = rej; r.readAsDataURL(f); });
      const r = await upload({ data: { organizationId, contentType: f.type as "image/png", base64 } });
      if (!r.ok) return setMsg(r.message);
      onUrl(r.ref, r.url); update(i, { logoUrl: r.ref });
    } catch { setMsg("The logo could not be uploaded."); } finally { setBusy(null); }
  }
  return <Fold title="Co-hosts and sponsors" badge={items.length ? `${items.length} added` : "None"}>
    <div className="flex items-center"><p className="mr-auto text-xs text-muted-foreground">Their logos can be placed on this event's certificate with one click.</p>
      <Button type="button" variant="outline" size="sm" disabled={items.length >= 8} onClick={() => onChange([...items, { name: "", role: "Co-host", logoUrl: null }])}><Plus />Add</Button></div>
    <div className="mt-3 space-y-2">{items.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
      {items.map((p, i) => <div key={i} data-row={`partner-${i}`}><div className="flex flex-wrap items-center gap-2 rounded-md border p-2">
        <label className="grid size-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl border border-dashed bg-background" title="Upload logo">
          {busy === i ? <LoaderCircle className="size-4 animate-spin" /> : p.logoUrl && urls[p.logoUrl] ? <img src={urls[p.logoUrl]} alt={`${p.name} logo`} className="size-full object-contain" /> : <ImagePlus className="size-5 text-muted-foreground" />}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void onFile(i, f); e.target.value = ""; }} /></label>
        <Input placeholder="Organization name" value={p.name} className="min-w-40 flex-1" onChange={(e) => update(i, { name: e.target.value })} />
        <Select value={PARTNER_ROLES.includes(p.role) ? p.role : "Co-host"} onValueChange={(v) => update(i, { role: v })}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent>{PARTNER_ROLES.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select>
        <PartnerLogoLink organizationId={organizationId} name={p.name} disabled={busy !== null} onSaved={(ref, url) => { onUrl(ref, url); update(i, { logoUrl: ref }); }} />
        <Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 /></Button>
      </div>{partnerGap(p) && <p role="alert" className="mt-1 text-xs font-medium text-destructive">{partnerGap(p)}</p>}</div>)}</div>
    {msg && <p className="mt-2 text-sm text-destructive">{msg}</p>}
  </Fold>;
}

function FeeTiersEditor({ tiers, showEarly, onChange }: { tiers: FeeTier[]; showEarly: boolean; onChange: (v: FeeTier[]) => void }) {
  const up = (i: number, p: Partial<FeeTier>) => onChange(tiers.map((t, j) => (j === i ? { ...t, ...p } : t)));
  const num = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  return <div className="rounded-2xl bg-muted/50 p-3">
    <div className="flex items-center"><div className="mr-auto"><p className="text-sm font-medium">Different fee for different people</p><p className="text-xs text-muted-foreground">For example Student ₹500, Faculty ₹1000. Leave empty for one fee for everyone.</p></div>
      <Button type="button" variant="outline" size="sm" disabled={tiers.length >= 10} onClick={() => onChange([...tiers, { name: "", fee: 0, earlyFee: null }])}><Plus />Add</Button></div>
    {tiers.length > 0 && <div className="mt-3 space-y-2">{tiers.map((t, i) => <div key={i} className="flex flex-wrap items-center gap-2">
      <Input placeholder="Category (e.g. Student)" value={t.name} className="min-w-36 flex-1" onChange={(e) => up(i, { name: e.target.value })} />
      <Input type="number" min={0} placeholder="Fee ₹" aria-label="Regular fee" value={t.fee || ""} className="w-28" onChange={(e) => up(i, { fee: num(e.target.value) })} />
      {showEarly && <Input type="number" min={0} placeholder="Early-bird ₹" aria-label="Early-bird fee" value={t.earlyFee ?? ""} className="w-32" onChange={(e) => up(i, { earlyFee: e.target.value === "" ? null : num(e.target.value) })} />}
      <Button type="button" variant="ghost" size="icon" aria-label="Remove" onClick={() => onChange(tiers.filter((_, j) => j !== i))}><Trash2 /></Button>
    </div>)}</div>}
  </div>;
}
