import type { SupabaseClient } from "@supabase/supabase-js";
import { AI_UNAVAILABLE, aiServiceState, type AiServiceState } from "./ai-service";

/** Null organization/event scope keeps platform diagnostics out of organizer audit reads. */
export async function recordAiService(feature: string, state: AiServiceState, status?: number) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("audit_logs").insert({
      action: "platform_ai_service", organization_id: null, event_id: null,
      metadata: { feature, state, ...(status === undefined ? {} : { status }) },
    });
    if (error) console.error("Platform AI status could not be recorded", error.code);
  } catch { console.error("Platform AI status could not be recorded"); }
}

export async function aiServiceFailure(feature: string, error: unknown) {
  const { GatewayError } = await import("@lovable.dev/ai-gateway");
  const status = error instanceof GatewayError ? error.httpStatus : undefined;
  if (error instanceof GatewayError) console.error("Platform AI failure", feature, error.code, error.ids);
  await recordAiService(feature, aiServiceState(status, error instanceof GatewayError ? error.code : undefined), status);
  return { ok: false as const, message: AI_UNAVAILABLE };
}

/** Preserve legacy requests/models; no retry or replay on an ambiguous outcome. */
export async function observedAiFetch(feature: string, url: string, init: RequestInit) {
  try {
    const response = await fetch(url, init);
    if (!response.ok) await recordAiService(feature, aiServiceState(response.status), response.status);
    return response;
  } catch (error) {
    await aiServiceFailure(feature, error);
    return new Response(null, { status: 503 });
  }
}

/** Drain once, reject terminal error frames and truncated streams before charging an organizer. */
export async function observedResponseText(feature: string, response: Response) {
  if (!response.body) return aiServiceFailure(feature, new Error("Missing AI response"));
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = ""; let text = ""; let completed = false;
  try {
    const consume = (line: string) => {
      if (!line.startsWith("data:")) return;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") return;
      const e = JSON.parse(payload) as { type?: string; delta?: string; error?: unknown };
      if (e.type === "error" || e.type === "gateway.error" || e.type === "response.failed" || e.type === "response.incomplete" || e.error) throw new Error("AI response failed");
      if (e.type === "response.output_text.delta" && e.delta) text += e.delta;
      if (e.type === "response.completed") completed = true;
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let i: number;
      while ((i = buffer.indexOf("\n")) >= 0) {
        consume(buffer.slice(0, i).trim()); buffer = buffer.slice(i + 1);
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) consume(buffer.trim());
    if (!completed || !text.trim()) throw new Error("Incomplete AI response");
    return { ok: true as const, text };
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    return aiServiceFailure(feature, error);
  } finally { reader.releaseLock(); }
}

export async function readAiService(db: SupabaseClient) {
  const { data, error } = await db.from("audit_logs").select("metadata,created_at")
    .eq("action", "platform_ai_service").is("organization_id", null)
    .order("created_at", { ascending: false }).limit(100);
  if (error) throw new Error("AI service status could not be loaded.");
  const seen = new Set<string>();
  return (data ?? []).flatMap((row) => {
    const m = row.metadata as { feature?: string; state?: AiServiceState; status?: number } | null;
    if (!m?.feature || !m.state || seen.has(m.feature)) return [];
    seen.add(m.feature);
    return [{ feature: m.feature, state: m.state, status: m.status ?? null, at: row.created_at as string }];
  });
}