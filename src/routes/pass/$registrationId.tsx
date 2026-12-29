import { useRef, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, ImageDown, LoaderCircle, Printer, Share2 } from "@/components/icons";
import { toast } from "sonner";
import { getEntryPass } from "@/lib/pass.functions";
import { EntryPassCard } from "@/components/EntryPassCard";
import { Button } from "@/components/ui/button";

const passQuery = (id: string) => queryOptions({ queryKey: ["entry-pass", id], queryFn: () => getEntryPass({ data: { id } }) });

export const Route = createFileRoute("/pass/$registrationId")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(passQuery(params.registrationId)),
  head: ({ loaderData }) => ({ meta: [
    { title: loaderData && !loaderData.unpublished ? `Entry pass — ${loaderData.eventTitle} | Utsara` : "Entry pass | Utsara" },
    { name: "description", content: "Your entry pass with QR code. Show it at the gate." },
    { property: "og:title", content: loaderData && !loaderData.unpublished ? `Entry pass — ${loaderData.eventTitle}` : "Utsara entry pass" },
    { property: "og:description", content: "Show this entry pass at the gate to check in." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: PassPage,
});

function PassPage() {
  const { registrationId } = Route.useParams();
  const { data } = useSuspenseQuery(passQuery(registrationId));
  const cardRef = useRef<HTMLElement>(null);
  const [saving, setSaving] = useState(false);
  const router = useRouter(); const navigate = useNavigate();
  if (!data) return <main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="font-display text-2xl font-semibold">Pass not found</h1><p className="mt-2 text-sm text-muted-foreground">Please check your Registration ID.</p><Button asChild className="mt-6"><Link to="/events">See events</Link></Button></main>;
  if (data.unpublished) return <main className="mx-auto max-w-md px-4 py-20 text-center"><h1 className="font-display text-2xl font-semibold">Pass not open yet</h1><p className="mt-2 text-sm text-muted-foreground">This pass will open once the organiser publishes the event.</p><Button asChild className="mt-6"><Link to="/events">See events</Link></Button></main>;
  const pass = data;
  async function goBack() {
    if (router.history.canGoBack()) { router.history.back(); return; }
    const { supabase } = await import("@/integrations/supabase/client");
    const { data: s } = await supabase.auth.getSession();
    void navigate({ to: s.session ? "/dashboard" : "/" });
  }
  async function share() {
    const url = window.location.href;
    if (navigator.share) { try { await navigator.share({ title: "My entry pass", url }); } catch { /* cancelled */ } }
    else await navigator.clipboard.writeText(url).catch(() => undefined);
  }
  async function savePng() {
    if (!cardRef.current) return; setSaving(true);
    try {
      const { toPng } = await import("html-to-image");
      const el = cardRef.current; const w = el.offsetWidth; const h = el.offsetHeight;
      const url = await toPng(el, { pixelRatio: 3, cacheBust: true, width: w, height: h, style: { margin: "0", transform: "none" }, filter: (n) => !(n instanceof HTMLElement && n.dataset["noExport"] === "true") });
      const a = document.createElement("a"); a.href = url; a.download = `entry-pass-${pass.registrationId}.png`; a.click();
    } catch { toast.error("Could not save the image. Please take a screenshot instead."); } finally { setSaving(false); }
  }
  return <main className="ember-glow relative isolate min-h-screen overflow-hidden bg-night px-4 py-8 print:bg-background [&>*]:relative [&>*]:z-10">
    <div className="mx-auto mb-3 max-w-[20rem] print:hidden"><Button size="sm" variant="ghost" className="text-night-foreground" onClick={() => void goBack()}><ArrowLeft />Back</Button></div>
    <div className="mx-auto w-full max-w-[20rem]"><EntryPassCard ref={cardRef} pass={pass} /></div>
    <div className="mx-auto mt-4 grid max-w-[20rem] grid-cols-3 gap-2 print:hidden">
      <Button size="sm" onClick={() => void savePng()} disabled={saving}>{saving ? <LoaderCircle className="animate-spin" /> : <ImageDown />}Save image</Button>
      <Button size="sm" variant="outline" onClick={() => window.print()}><Printer />Print</Button>
      <Button size="sm" variant="outline" onClick={() => void share()}><Share2 />Share</Button>
    </div>
    <p className="mx-auto mt-3 max-w-[20rem] text-center text-xs text-night-foreground/70 print:hidden">Tip: save the image in your phone gallery. It works at the gate even without internet.</p>
  </main>;
}
