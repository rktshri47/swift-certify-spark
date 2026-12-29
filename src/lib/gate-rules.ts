/** Where an ID came from: the camera, the keyboard, or a tap on "Confirm entry" after the person was shown. */
export type GateSource = "camera" | "typed" | "confirmed";

/** A typed ID may belong to someone else, and a complimentary guest has no payment to show, so staff look first. Other scans stay instant. */
export const needsConfirm = (source: GateSource, complimentary: boolean) => source === "typed" || (source === "camera" && complimentary);

/** What happens to a person found on this device's guest list. Only "ok" checks them in. */
export function gateDecision(p: { checkinStatus: boolean; feeDue?: number | undefined; complimentary?: boolean | undefined }, source: GateSource): "duplicate" | "fee_due" | "confirm" | "ok" {
  if (p.checkinStatus) return "duplicate";
  if ((p.feeDue ?? 0) > 0) return "fee_due";
  return needsConfirm(source, Boolean(p.complimentary)) ? "confirm" : "ok";
}
