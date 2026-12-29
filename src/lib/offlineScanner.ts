import Dexie, { type EntityTable } from "dexie";
import { gateDecision, type GateSource } from "./gate-rules";

export interface CachedParticipant {
  id: string;
  eventId: string;
  certificateId: string;
  name: string;
  mobileSuffix: string;
  checkinStatus: boolean;
  organization?: string | undefined;
  role?: string | undefined;
  roleDetail?: string | undefined;
  photoUrl?: string | undefined;
  /** Fee still to collect at the counter (0 = paid or free). Shown only on the scanner, never on the pass. */
  feeDue?: number | undefined;
  feeCategory?: string | undefined;
  /** Organizer waived the fee. */
  complimentary?: boolean | undefined;
  /** 1 = confirmed by the server, 0 = waiting to sync. Numbers because IndexedDB cannot index booleans. */
  synced: 0 | 1;
  checkedInAt?: string | undefined;
  /** Set when the server reported this badge was already checked in elsewhere. */
  conflict?: string | undefined;
}

export interface CachedEvent {
  eventId: string;
  title: string;
  downloadedAt: string;
}

const db = new Dexie("CerGeMA_Offline_DB") as Dexie & {
  participants: EntityTable<CachedParticipant, "certificateId">;
  events: EntityTable<CachedEvent, "eventId">;
};
db.version(1).stores({ participants: "certificateId, eventId, checkinStatus, synced" });
db.version(2)
  .stores({ participants: "certificateId, eventId, synced, [eventId+synced]", events: "eventId" })
  .upgrade((tx) => tx.table("participants").toCollection().modify((p) => { p.synced = p.synced ? 1 : 0; }));
export { db };

export async function precacheEventRoster(
  event: { eventId: string; title: string; downloadedAt: string },
  roster: Omit<CachedParticipant, "synced">[],
) {
  await db.transaction("rw", db.participants, db.events, async () => {
    // Keep local check-ins that the server has not confirmed yet.
    const pending = await db.participants.where("[eventId+synced]").equals([event.eventId, 0]).toArray();
    const pendingIds = new Set(pending.map((p) => p.certificateId));
    await db.participants.where("eventId").equals(event.eventId).filter((p) => !pendingIds.has(p.certificateId)).delete();
    await db.participants.bulkPut(roster.filter((p) => !pendingIds.has(p.certificateId)).map((p) => ({ ...p, synced: 1 as const })));
    await db.events.put(event);
  });
}

export function normalizeBadgeToken(scanned: string) {
  return scanned.trim().split(/[/?#]/).filter(Boolean).pop()?.toUpperCase() ?? "";
}

export async function processGateCheckin(eventId: string, scannedToken: string, source: GateSource = "camera") {
  const token = normalizeBadgeToken(scannedToken);
  const record = token ? await db.participants.get(token) : undefined;
  if (!record || record.eventId !== eventId) return { success: false, kind: "invalid" as const, message: "Invalid pass — not registered for this event" };
  const person = { name: record.name, organization: record.organization, role: record.role, roleDetail: record.roleDetail, certificateId: record.certificateId, photoUrl: record.photoUrl, feeDue: record.feeDue ?? 0, feeCategory: record.feeCategory };
  const decision = gateDecision(record, source);
  if (decision === "duplicate") return { success: false, kind: "duplicate" as const, message: `Already checked in${record.checkedInAt ? ` at ${new Date(record.checkedInAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}` : ""}`, person };
  if (decision === "fee_due") return { success: false, kind: "fee_due" as const, message: `Fee pending: ₹${record.feeDue}`, person };
  if (decision === "confirm") return { success: false, kind: "confirm" as const, message: record.complimentary ? "Complimentary guest: check before entry" : "Check the person before entry", person };
  await db.participants.update(token, { checkinStatus: true, synced: 0, checkedInAt: new Date().toISOString() });
  return { success: true, kind: "ok" as const, message: record.complimentary ? "Entry approved • Complimentary" : "Entry approved", person };
}

/** After the counter collects the fee on the server, reflect it on this device. */
export async function markFeeCollected(certificateId: string, checkedInAt: string) {
  await db.participants.update(certificateId.toUpperCase(), { feeDue: 0, checkinStatus: true, synced: 1, checkedInAt });
}

export async function pendingCheckins(eventId: string) {
  return db.participants.where("[eventId+synced]").equals([eventId, 0]).toArray();
}

export async function unsyncedCount(eventId: string) {
  return db.participants.where("[eventId+synced]").equals([eventId, 0]).count();
}

export async function applySyncResults(results: { certificateId: string; status: "accepted" | "duplicate" | "unknown"; checkedInAt?: string | undefined }[]) {
  await db.transaction("rw", db.participants, async () => {
    for (const r of results) {
      if (r.status === "unknown") await db.participants.update(r.certificateId, { checkinStatus: false, synced: 1, conflict: "Not found on server" });
      else await db.participants.update(r.certificateId, {
        synced: 1,
        checkinStatus: true,
        ...(r.checkedInAt ? { checkedInAt: r.checkedInAt } : {}),
        conflict: r.status === "duplicate" ? "Already checked in on another device" : undefined,
      });
    }
  });
}

export async function getCachedEvent(eventId: string) {
  return db.events.get(eventId);
}

export async function rosterStats(eventId: string) {
  const all = await db.participants.where("eventId").equals(eventId).toArray();
  return { total: all.length, checkedIn: all.filter((p) => p.checkinStatus).length };
}

/** Add a walk-in registered at the counter to this device's guest list. */
export async function addSpotParticipant(p: Omit<CachedParticipant, "synced">) {
  await db.participants.put({ ...p, synced: 1 });
}
