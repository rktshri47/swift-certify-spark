import type { CommitteeGroup } from "@/lib/cergema.types";

/** Accepts the new {group,names} shape and the older flat {name,role} list. */
export function normalizeCommittee(raw: unknown): CommitteeGroup[] {
  if (!Array.isArray(raw)) return [];
  const groups: CommitteeGroup[] = []; const flat: string[] = [];
  for (const r of raw as { group?: unknown; names?: unknown; name?: unknown; role?: unknown }[]) {
    if (r && typeof r.group === "string") groups.push({ group: r.group, names: String(r.names ?? "") });
    else if (r && typeof r.name === "string") flat.push(r.role ? `${r.name}, ${r.role}` : r.name);
  }
  if (flat.length) groups.push({ group: "Organizing team", names: flat.join("\n") });
  return groups;
}

/** Adds event groups missing from the souvenir; existing souvenir groups get any new names appended. */
export function mergeCommittee(book: CommitteeGroup[], event: CommitteeGroup[]): CommitteeGroup[] {
  const out = book.map((g) => ({ ...g }));
  for (const e of event) {
    const hit = out.find((g) => g.group.trim().toLowerCase() === e.group.trim().toLowerCase());
    if (!hit) { out.push({ ...e }); continue; }
    const have = new Set(hit.names.split("\n").map((n) => n.trim()).filter(Boolean));
    const add = e.names.split("\n").map((n) => n.trim()).filter((n) => n && !have.has(n));
    if (add.length) hit.names = [hit.names.trim(), ...add].filter(Boolean).join("\n");
  }
  return out.slice(0, 15);
}
