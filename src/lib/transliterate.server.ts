import { AI_UNAVAILABLE } from "./ai-service";
import { langInfo } from "./languages";

export async function aiTransliterate(language: string, names: string[]) {
    if (language === "en") return { ok: true as const, names: names };
    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) { await (await import("./ai-service.server")).recordAiService("Name writing", "configuration"); return { ok: false as const, message: AI_UNAVAILABLE }; }
    const lang = langInfo(language);
    const prompt = `Transliterate each person's name below from English (Latin letters) into ${lang.name} script (${lang.native}), exactly as it would be pronounced and commonly written by native speakers. Do NOT translate meanings; keep the sound. Keep initials as their spoken letter form. Return ONLY a JSON array of strings, same order and same count (${names.length}).\n${JSON.stringify(names)}`;
    try {
      const res = await (await import("./ai-service.server")).observedAiFetch("Name writing", "https://ai.gateway.lovable.dev/v1/responses", {
        method: "POST", headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
        body: JSON.stringify({ model: "openai/gpt-6-astra", stream: true, store: false, reasoning: { effort: "low" }, input: prompt }),
      });
      if (!res.ok || !res.body) { console.error("transliterate failed", res.status); return { ok: false as const, message: AI_UNAVAILABLE }; }
      const output = await (await import("./ai-service.server")).observedResponseText("Name writing", res);
      if (!output.ok) return output;
      const text = output.text;
      const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)) as unknown;
      if (!Array.isArray(arr) || arr.length !== names.length) return { ok: false as const, message: "Names could not be converted. Please try again." };
      await (await import("./ai-service.server")).recordAiService("Name writing", "available");
      return { ok: true as const, names: arr.map((x) => String(x ?? "").trim().slice(0, 120)) };
    } catch (e) { console.error("transliterate error", e); return { ok: false as const, message: "Names could not be converted right now. Please try again." }; }
  }
