import { useEffect, useRef, useState } from "react";
import { Download, ImageDown, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import certificateBackground from "@/assets/certificate-bg.jpg.asset.json";
import { defaultLayout, type CertificateTemplate } from "@/lib/certificate-template";

type Participant = { certificateId: string; nameEnglish: string; nameLocal?: string | null; eventTitle: string; organizationName: string; hash: string };

async function loadImage(src: string) {
  const img = new Image(); img.crossOrigin = "anonymous"; img.src = src; await img.decode(); return img;
}

export function CertificateRenderer({ participant, template, preview, onPick }: {
  participant: Participant; template?: CertificateTemplate | null; preview?: boolean; onPick?: (x: number, y: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(true);
  const [error, setError] = useState("");
  const portrait = template?.orientation === "portrait";
  const layout = template?.layout ?? defaultLayout;

  async function render() {
    const canvas = canvasRef.current; if (!canvas) return;
    setRendering(true); setError("");
    try {
      await document.fonts.ready;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("no canvas");
      const W = portrait ? 1240 : 1754, H = portrait ? 1754 : 1240;
      canvas.width = W; canvas.height = H;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
      try { ctx.drawImage(await loadImage(template?.backgroundUrl || certificateBackground.url), 0, 0, W, H); } catch { /* plain background */ }
      ctx.textAlign = "center";
      const n = layout.name;
      ctx.fillStyle = n.color; ctx.font = `700 ${n.size}px 'Noto Sans Devanagari', sans-serif`;
      ctx.fillText(participant.nameLocal ? `${participant.nameEnglish} · ${participant.nameLocal}` : participant.nameEnglish, n.x * W, n.y * H);
      const s = layout.secondary;
      ctx.fillStyle = s.color; ctx.font = `${s.size}px 'Noto Sans', 'Noto Sans Devanagari', sans-serif`;
      s.text.replaceAll("{event}", participant.eventTitle).replaceAll("{organization}", participant.organizationName).split("\n")
        .forEach((line, i) => ctx.fillText(line, s.x * W, s.y * H + i * s.size * 1.4));
      for (const sig of layout.signatures) {
        const x = sig.x * W, y = sig.y * H;
        if (sig.imageUrl) { try { const img = await loadImage(sig.imageUrl); const h = 90, w = (img.width / img.height) * h; ctx.drawImage(img, x - w / 2, y - h - 12, w, h); } catch { /* skip */ } }
        ctx.strokeStyle = "#4e5b55"; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 140, y - 6); ctx.lineTo(x + 140, y - 6); ctx.stroke();
        ctx.fillStyle = "#17211d"; ctx.font = "600 24px 'Noto Sans', sans-serif"; ctx.fillText(sig.name, x, y + 24);
        ctx.fillStyle = "#4e5b55"; ctx.font = "18px 'Noto Sans', sans-serif"; ctx.fillText(sig.title, x, y + 50);
      }
      const QRCode = (await import("qrcode")).default;
      const size = Math.round(layout.qr.size * W);
      const qr = await loadImage(await QRCode.toDataURL(`${window.location.origin}/verify/${participant.certificateId}`, { margin: 1, width: size, color: { dark: "#17211d", light: "#ffffff" } }));
      ctx.drawImage(qr, layout.qr.x * W - size / 2, layout.qr.y * H - size / 2, size, size);
      ctx.textAlign = "right"; ctx.font = "13px monospace"; ctx.fillStyle = "#708078";
      ctx.fillText(`SECURE HASH ${participant.hash.slice(0, 32)}…`, W - 70, H - 34);
      setRendering(false);
    } catch { setRendering(false); setError("Certificate preview could not be rendered on this device."); }
  }
  useEffect(() => { void render(); }, [participant.certificateId, JSON.stringify(template)]);

  function png() { const a = document.createElement("a"); a.download = `Certificate_${participant.certificateId}.png`; a.href = canvasRef.current?.toDataURL("image/png", 1) ?? ""; a.click(); }
  async function pdf() {
    const canvas = canvasRef.current; if (!canvas) return;
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ orientation: portrait ? "portrait" : "landscape", unit: "px", format: [canvas.width, canvas.height] });
    doc.addImage(canvas.toDataURL("image/png", 1), "PNG", 0, 0, canvas.width, canvas.height);
    doc.save(`Certificate_${participant.certificateId}.pdf`);
  }
  function pick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!onPick) return; const r = e.currentTarget.getBoundingClientRect();
    onPick(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  }
  return <div className="space-y-4">
    <div className="relative overflow-hidden rounded-md border bg-muted">
      <canvas ref={canvasRef} onClick={pick} className={`h-auto w-full ${onPick ? "cursor-crosshair" : ""}`} aria-label="Certificate preview" />
      {rendering && <div className="pointer-events-none absolute inset-0 grid place-items-center bg-background/60"><LoaderCircle className="size-7 animate-spin text-primary" /></div>}
    </div>
    {error && <p className="text-sm text-destructive">{error}</p>}
    {!preview && <div className="flex flex-wrap gap-2"><Button onClick={() => void pdf()} disabled={rendering}><Download />Download PDF</Button><Button variant="outline" onClick={png} disabled={rendering}><ImageDown />Save PNG</Button></div>}
  </div>;
}
