export type ParsedVideo =
  | { kind: "iframe"; src: string; provider: "YouTube" | "Vimeo" | "Loom" }
  | { kind: "file"; src: string; provider: "Video file" }
  | { kind: "invalid"; reason: string };

export function parseVideoUrl(raw: string | null | undefined): ParsedVideo | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  let url: URL;
  try { url = new URL(value); } catch { return { kind: "invalid", reason: "This is not a full web link. It should start with https://" }; }
  const host = url.hostname.replace(/^www\.|^m\./, "");
  const ytId = (id: string | null | undefined) => (id && /^[\w-]{6,20}$/.test(id) ? id : null);
  if (host === "youtu.be") {
    const id = ytId(url.pathname.slice(1).split("/")[0]);
    if (id) return { kind: "iframe", provider: "YouTube", src: `https://www.youtube-nocookie.com/embed/${id}` };
  }
  if (host.endsWith("youtube.com") || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    const id = ytId(url.searchParams.get("v")) ?? (["shorts", "embed", "live", "v"].includes(parts[0] ?? "") ? ytId(parts[1]) : null);
    if (id) return { kind: "iframe", provider: "YouTube", src: `https://www.youtube-nocookie.com/embed/${id}` };
    return { kind: "invalid", reason: "Open the YouTube video itself and copy its link." };
  }
  if (host.endsWith("vimeo.com")) {
    const id = url.pathname.split("/").find((p) => /^\d+$/.test(p));
    if (id) return { kind: "iframe", provider: "Vimeo", src: `https://player.vimeo.com/video/${id}` };
    return { kind: "invalid", reason: "Copy the link of the Vimeo video itself." };
  }
  if (host.endsWith("loom.com")) {
    const id = url.pathname.split("/").filter(Boolean)[1];
    if (id) return { kind: "iframe", provider: "Loom", src: `https://www.loom.com/embed/${id}` };
  }
  if (url.protocol === "https:" && /\.(mp4|webm|ogg|mov)$/i.test(url.pathname)) return { kind: "file", provider: "Video file", src: value };
  if (host.includes("drive.google.com") || host.includes("canva.com") || host.includes("dropbox.com")) {
    return { kind: "invalid", reason: "Google Drive, Canva and Dropbox links can't be played here. Upload the video to YouTube and paste that link." };
  }
  return { kind: "invalid", reason: "Use a YouTube, Vimeo or Loom link, or a direct .mp4 / .webm file link." };
}
