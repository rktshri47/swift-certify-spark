import { langInfo } from "./languages";

export async function aiTransliterate(language: string, names: string[]) {
    if (language === "en") return { ok: true as const, names: names };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) return { ok: false as const, message: "Automatic name writing is not set up yet." };
    const lang = langInfo(language);
    const prompt = `Transliterate each person's name below from English (Latin letters) into ${lang.name} script (${lang.native}), exactly as it would be pronounced and commonly written by native speakers. Do NOT translate meanings; keep the sound. Keep initials as their spoken letter form. Return ONLY a JSON array of strings, same order and same count (${names.length}).\n${JSON.stringify(names)}`;
    try {
      const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
        method: "POST", headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
        body: JSON.stringify({ model: "openai/gpt-6-astra", stream: true, store: false, reasoning: { effort: "low" }, input: prompt }),
      });
      if (!res.ok || !res.body) { console.error("transliterate failed", res.status, await res.text().catch(() => "")); return { ok: false as const, message: res.status === 429 ? "Too many requests right now. Please try again in a minute." : "Names could not be converted right now. Please try again." }; }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = ""; let text = "";
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (!line.startsWith("data:")) continue;
          const payload = line.slice(5).trim(); if (payload === "[DONE]") continue;
          try { const ev = JSON.parse(payload) as { type?: string; delta?: string }; if (ev.type === "response.output_text.delta" && ev.delta) text += ev.delta; } catch { /* partial */ }
        }
      }
      const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)) as unknown;
      if (!Array.isArray(arr) || arr.length !== names.length) return { ok: false as const, message: "Names could not be converted. Please try again." };
      return { ok: true as const, names: arr.map((x) => String(x ?? "").trim().slice(0, 120)) };
    } catch (e) { console.error("transliterate error", e); return { ok: false as const, message: "Names could not be converted right now. Please try again." }; }
  }
