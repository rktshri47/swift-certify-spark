import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, LoaderCircle } from "@/components/icons";
import { selfUploadPhoto } from "@/lib/pass.functions";
import { shrinkPhoto } from "@/lib/photo-shrink";
import { Button } from "@/components/ui/button";

/** Lets an attendee add their own photo (only while no photo is on file). */
export function SelfPhotoUpload({ registrationId, onSaved, label = "Upload your photo" }: { registrationId: string; onSaved?: () => void; label?: string }) {
  const upload = useServerFn(selfUploadPhoto);
  const [busy, setBusy] = useState(false); const [note, setNote] = useState(""); const [done, setDone] = useState(false);
  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
    setBusy(true); setNote("");
    try { const r = await upload({ data: { id: registrationId, base64: await shrinkPhoto(file) } }); if (r.ok) { setDone(true); setNote("Photo saved. It now shows on your entry pass."); onSaved?.(); } else setNote(r.message); }
    catch { setNote("This photo could not be used. Please try another one."); } finally { setBusy(false); }
  }
  if (done) return <p role="status" className="text-sm font-medium text-primary">{note}</p>;
  return <div className="space-y-1.5">
    <Button asChild variant="outline" className="w-full" disabled={busy}>
      <label className="cursor-pointer">{busy ? <LoaderCircle className="animate-spin" /> : <Camera />}{label}<input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => void pick(e)} /></label>
    </Button>
    <p className="text-xs text-muted-foreground">{note || "A clear face photo helps at the gate. You can add it only once; ask the organizer to change it later."}</p>
  </div>;
}
