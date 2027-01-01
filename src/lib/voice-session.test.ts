import { describe, expect, it } from "vitest";
import { startVoice, type Recognition } from "./voice-session";

function setup(opts: { value?: string; maxLength?: number } = {}) {
  const rounds: Recognition[] = [];
  const s = { value: opts.value ?? "", status: "", ended: 0 };
  const voice = startVoice({
    create: () => {
      const r: Recognition = { lang: "", continuous: false, interimResults: false, onresult: null, onerror: null, onend: null, start() {}, stop() { this.onend?.(); }, abort() {} };
      rounds.push(r); return r;
    },
    continuous: true, maxLength: opts.maxLength ?? 1500, getValue: () => s.value, setValue: (v) => { s.value = v; },
    onStatus: (t) => { s.status = t; }, onEnd: () => { s.ended++; },
  });
  const now = () => rounds[rounds.length - 1]!;
  const say = (text: string, isFinal = true) => now().onresult?.({ results: [{ isFinal, 0: { transcript: text } }] });
  return { s, rounds, voice, now, say };
}

describe("startVoice", () => {
  it("keeps listening when the browser ends a round after a pause", () => {
    const t = setup();
    t.say("a two-day workshop"); t.now().onend?.();
    expect(t.s.ended).toBe(0);
    t.say("for school teachers");
    expect(t.s.value).toBe("a two-day workshop for school teachers");
    expect(t.rounds).toHaveLength(2);
  });
  it("adds to text that is already there and replaces interim words", () => {
    const t = setup({ value: "Annual fest" });
    t.say("with mu", false); t.say("with music");
    expect(t.s.value).toBe("Annual fest with music");
  });
  it("stops when asked", () => {
    const t = setup();
    t.say("hello"); t.voice.stop();
    expect(t.s.ended).toBe(1);
    expect(t.rounds).toHaveLength(1);
    expect(t.s.value).toBe("hello");
  });
  it("survives one silence but switches off after a long one", () => {
    const t = setup();
    for (let i = 0; i < 2; i++) { t.now().onerror?.({ error: "no-speech" }); t.now().onend?.(); }
    expect(t.s.ended).toBe(0);
    t.now().onerror?.({ error: "no-speech" }); t.now().onend?.();
    expect(t.s.ended).toBe(1);
    expect(t.s.status).toContain("long silence");
  });
  it("counts silence afresh after speech", () => {
    const t = setup();
    t.now().onend?.(); t.now().onend?.(); t.say("still here"); t.now().onend?.(); t.now().onend?.();
    expect(t.s.ended).toBe(0);
  });
  it("does not restart after a real error", () => {
    const t = setup();
    t.now().onerror?.({ error: "not-allowed" });
    expect(t.s.ended).toBe(1);
    expect(t.rounds).toHaveLength(1);
    expect(t.s.status).toContain("permission denied");
  });
  it("keeps what the person typed", () => {
    const t = setup();
    t.say("helo"); t.s.value = "hello"; t.say("helo there");
    expect(t.s.value).toBe("hello");
    expect(t.s.ended).toBe(1);
  });
  it("keeps typing made during a pause", () => {
    const t = setup();
    t.say("helo"); t.s.value = "hello"; t.now().onend?.();
    expect(t.s.ended).toBe(1);
    expect(t.s.value).toBe("hello");
  });
  it("stops at the character limit", () => {
    const t = setup({ maxLength: 5 });
    t.say("too long");
    expect(t.s.value).toBe("too l");
    expect(t.s.ended).toBe(1);
    expect(t.s.status).toContain("full");
  });
});
