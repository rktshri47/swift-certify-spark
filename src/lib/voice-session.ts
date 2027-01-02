type SpeechResult = { isFinal: boolean; [index: number]: { transcript: string } };
export type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};

const LISTENING = "Listening… Pauses are fine. Tap stop when finished.";
const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone permission denied. You can still type.",
  "service-not-allowed": "Voice input is unavailable in this browser. You can still type.",
  "audio-capture": "No microphone found. You can still type.",
  network: "Voice connection failed. You can still type.",
  "language-not-supported": "Your browser's voice language is unavailable. You can still type.",
};
/** Listening rounds in a row without a word before the microphone is switched off. */
const QUIET_ROUNDS = 3;

/**
 * Listens until the speaker taps stop. Browsers end a round on their own after a short pause, so a new
 * round starts and adds to the text. Ends by itself on an error, a full box, typing, or a long silence.
 */
export function startVoice(o: {
  create: () => Recognition;
  /** One round per pause on Android, where a continuous round repeats words. */
  continuous: boolean;
  maxLength: number; getValue: () => string; setValue: (value: string) => void;
  onStatus: (status: string) => void; onEnd: () => void;
}): { stop: () => void; cancel: () => void } {
  let active: Recognition | null = null;
  let previous = o.getValue();
  let stopping = false;
  let quiet = 0;

  function release() {
    if (!active) return;
    active.onresult = null; active.onerror = null; active.onend = null;
    active = null;
  }
  function finish(status: string) { release(); o.onStatus(status); o.onEnd(); }
  function abort() { const a = active; release(); a?.abort(); }

  function round() {
    const a = o.create();
    active = a;
    // Leave language unset: use the browser's default speech language.
    a.continuous = o.continuous;
    a.interimResults = true;
    const base = previous.trimEnd();
    let heard = false;
    a.onresult = (event) => {
      // Do not overwrite a correction typed while the microphone was running.
      if (o.getValue() !== previous) { abort(); finish("Voice stopped. Your edits are kept."); return; }
      let final = ""; let interim = "";
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result?.[0]?.transcript ?? "";
        if (result?.isFinal) final += text; else interim += text;
      }
      const spoken = [final.trim(), interim.trim()].filter(Boolean).join(" ");
      if (spoken) {
        heard = true;
        previous = [base, spoken].filter(Boolean).join(" ").slice(0, o.maxLength);
        o.setValue(previous);
      }
      if (previous.length >= o.maxLength) { stopping = true; a.stop(); }
    };
    a.onerror = ({ error }) => {
      // Silence is not a failure: the round ends and the next one starts.
      if (error === "no-speech") return;
      finish(ERRORS[error] ?? "Voice input stopped. You can still type.");
    };
    a.onend = () => {
      quiet = heard ? 0 : quiet + 1;
      if (stopping) return finish(previous.length >= o.maxLength ? "The text box is full. Review your text." : "Voice input finished. Review your text.");
      if (o.getValue() !== previous) return finish("Voice stopped. Your edits are kept.");
      if (quiet >= QUIET_ROUNDS) return finish("Voice stopped after a long silence. Tap the microphone to go on.");
      release();
      try { round(); } catch { finish("Voice input stopped. Tap the microphone to go on."); }
    };
    a.start();
  }

  round();
  o.onStatus(LISTENING);
  return { stop: () => { stopping = true; active?.stop(); }, cancel: abort };
}
