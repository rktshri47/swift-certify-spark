import { parseVideoUrl } from "@/lib/video-utils";

export function TeaserPlayer({ url, title = "Event teaser video" }: { url: string | null | undefined; title?: string }) {
  const v = parseVideoUrl(url);
  if (!v || v.kind === "invalid") return null;
  return (
    <div className="aspect-video w-full overflow-hidden rounded-2xl border bg-muted shadow-sm">
      {v.kind === "iframe" ? (
        <iframe src={v.src} title={title} className="size-full" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <video src={v.src} controls preload="metadata" className="size-full bg-foreground object-contain" />
      )}
    </div>
  );
}

export function TeaserVideoField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const v = parseVideoUrl(value);
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input type="url" value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://youtu.be/… or Vimeo / Loom / .mp4 link" className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm" />
        {value && <button type="button" onClick={() => onChange("")} className="rounded-md border px-3 text-sm hover:bg-muted">Clear</button>}
      </div>
      {!v && <p className="text-xs text-muted-foreground">Paste a YouTube (including Shorts), Vimeo or Loom link, or a direct video file link. Optional.</p>}
      {v?.kind === "invalid" && <p className="text-sm text-destructive">{v.reason}</p>}
      {v && v.kind !== "invalid" && <><p className="text-xs text-muted-foreground">{v.provider} video detected — play it below to check it works.</p><TeaserPlayer url={value} /></>}
    </div>
  );
}
