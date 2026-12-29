import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Clock3, ExternalLink, LoaderCircle, Video } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { joinMyOnlineEvent, watchMyEventRecording, type MyRegistration } from "@/lib/certificate.functions";
import { joinOpensAt, joinState, recordingState } from "@/lib/online-join";

const when = (ms: number) => `${new Date(ms).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })} IST`;

/** Join button of one online or hybrid registration. Joining also records the attendance. */
export function JoinOnline({ reg, onJoined }: { reg: MyRegistration; onJoined: () => void }) {
  const join = useServerFn(joinMyOnlineEvent);
  const watch = useServerFn(watchMyEventRecording);
  const recording = useMutation({ mutationFn: watch });
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false); const [err, setErr] = useState(""); const [url, setUrl] = useState("");
  // The button opens by itself while the page stays open.
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(t); }, []);
  const state = joinState({ eventType: reg.eventType, published: reg.isPublished, completed: reg.isCompleted, startDate: reg.startDate, endDate: reg.endDate, paymentStatus: reg.paymentStatus, hasLink: reg.hasMeetingLink }, now);
  const recordingStatus = recordingState({ eventType: reg.eventType, published: reg.isPublished, completed: reg.isCompleted, startDate: reg.startDate, endDate: reg.endDate, paymentStatus: reg.paymentStatus, hasLink: reg.hasRecordingLink }, now);
  const watching = recordingStatus === "open";
  if (state === "none") return null;

  async function go() {
    setBusy(true); setErr("");
    // Opened before waiting for the server, otherwise phones block the new tab.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      if (watching) {
        const r = await recording.mutateAsync({ data: { participantId: reg.participantId } });
        if (!r.ok) { tab?.close(); setErr(r.message); return; }
        setUrl(r.url); if (tab) tab.location.href = r.url;
        return;
      }
      const r = await join({ data: { participantId: reg.participantId } });
      if (!r.ok) { tab?.close(); setErr(r.message); return; }
      setUrl(r.url); if (tab) tab.location.href = r.url;
      if (!r.attended) setErr("Your attendance could not be saved. Please press Join online once more.");
      onJoined();
    } catch { tab?.close(); setErr(watching ? "Could not open the recording. Please try again." : "Could not open the meeting. Please try again."); } finally { setBusy(false); }
  }

  if (!watching && state !== "open") {
    const text = state === "ended" && recordingStatus === "fee" && reg.hasRecordingLink ? "Recording opens after the fee is paid" : { waiting: "Joining link will appear here", fee: "Join opens after the fee is paid", early: `Join opens ${when(joinOpensAt(reg.startDate))}`, ended: "Online session ended" }[state];
    return <><span className="inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-1 text-xs font-medium"><Clock3 className="size-3.5 shrink-0" />{text}</span><Note text={state === "early" ? reg.joinNote : null} /></>;
  }
  return <><Button size="sm" disabled={busy} onClick={() => void go()}>{busy ? <LoaderCircle className="animate-spin" /> : <Video />}{watching ? "Watch recording" : "Join online"}</Button>
    <Note text={watching ? null : reg.joinNote} />
    {url && <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex w-full items-center gap-1 text-xs font-semibold text-primary"><ExternalLink className="size-3.5" />{watching ? "Recording did not open? Tap here" : "Meeting did not open? Tap here"}</a>}
    {err && <p role="alert" className="w-full text-xs text-destructive">{err}</p>}</>;
}

function Note({ text }: { text: string | null }) {
  return text ? <p className="w-full whitespace-pre-line break-words text-xs text-muted-foreground">{text}</p> : null;
}
