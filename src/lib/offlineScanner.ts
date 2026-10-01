import Dexie, { type EntityTable } from "dexie";

export interface CachedParticipant {
  id: string;
  eventId: string;
  certificateId: string;
  name: string;
  mobileSuffix: string;
  checkinStatus: boolean;
  synced: boolean;
  checkedInAt?: string;
}

const db = new Dexie("CerGeMA_Offline_DB") as Dexie & { participants: EntityTable<CachedParticipant, "certificateId"> };
db.version(1).stores({ participants: "certificateId, eventId, checkinStatus, synced" });
export { db };

export async function precacheEventRoster(roster: CachedParticipant[]) {
  await db.transaction("rw", db.participants, async () => {
    await db.participants.bulkPut(roster.map((participant) => ({ ...participant, synced: true })));
  });
}

export async function processGateCheckin(scannedToken: string) {
  const token = scannedToken.trim().toUpperCase().split("/").pop() ?? "";
  const record = await db.participants.get(token);
  if (!record) return { success: false, message: "Invalid or unregistered badge" };
  if (record.checkinStatus) return { success: false, message: `Already checked in: ${record.name}` };
  await db.participants.update(token, { checkinStatus: true, synced: false, checkedInAt: new Date().toISOString() });
  return { success: true, message: `Welcome, ${record.name}!` };
}

export async function unsyncedCount() { return db.participants.where("synced").equals(0).count(); }