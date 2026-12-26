import { useEffect, useRef, useState, type ReactNode } from "react";
import { Mic, Square } from "@/components/icons";
import { Button } from "@/components/ui/button";

type SpeechResult = { isFinal: boolean; [index: number]: { transcript: string } };
type Recognition = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

/** Uses the browser's speech service only after a deliberate microphone click. */
export function VoiceInput({ value, onChange, maxLength, disabled = false, field, children }: {
  value: string; onChange: (value: string) => void; maxLength: number; disabled?: boolean; field: string; children: ReactNode;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [status, setStatus] = useState("");
  const recognition = useRef<Recognition | null>(null);
  const current = useRef({ value, onChange });
  current.current = { value, onChange };

  function cancel() {
    const active = recognition.current;
    recognition.current = null;
    if (active) {
      active.onresult = null; active.onerror = null; active.onend = null;
      active.abort();
    }
  }
  useEffect(() => {
    const browser = window as SpeechWindow;
    setSupported(window.isSecureContext && Boolean(browser.SpeechRecognition ?? browser.webkitSpeechRecognition));
    return cancel;
  }, []);
  useEffect(() => {
    if (disabled) { cancel(); setListening(false); setStatus(""); }
  }, [disabled]);

  function toggle() {
    if (recognition.current) { recognition.current.stop(); return; }
    const browser = window as SpeechWindow;
    const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Constructor || disabled) return;
    const active = new Constructor();
    recognition.current = active;
    // Leave language unset: use the browser's default speech language.
    // The Web Speech API does not guarantee multilingual auto-detection.
    active.continuous = false;
    active.interimResults = true;
    let previous = current.current.value;
    const base = previous.trimEnd();
    let failed = false;
    active.onresult = (event) => {
      // Do not overwrite a correction typed while the microphone was running.
      if (current.current.value !== previous) {
        cancel(); setListening(false); setStatus("Voice stopped. Your edits are kept."); return;
      }
      let final = ""; let interim = "";
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result?.[0]?.transcript ?? "";
        if (result?.isFinal) final += text; else interim += text;
      }
      const spoken = [final.trim(), interim.trim()].filter(Boolean).join(" ");
      if (spoken) {
        previous = [base, spoken].filter(Boolean).join(" ").slice(0, maxLength);
        current.current.value = previous;
        current.current.onChange(previous);
      }
      setStatus("Listening… Speak now. Tap stop when finished.");
      if (previous.length >= maxLength) active.stop();
    };
    active.onerror = ({ error }) => {
      failed = true;
      const messages: Record<string, string> = {
        "not-allowed": "Microphone permission denied. You can still type.",
        "service-not-allowed": "Voice input is unavailable in this browser. You can still type.",
        "audio-capture": "No microphone found. You can still type.",
        "no-speech": "No speech heard. Tap the microphone to try again.",
        network: "Voice connection failed. You can still type.",
        "language-not-supported": "Your browser's voice language is unavailable. You can still type.",
      };
      setStatus(messages[error] ?? "Voice input stopped. You can still type.");
      setListening(false);
    };
    active.onend = () => {
      if (recognition.current !== active) return;
      recognition.current = null; setListening(false);
      if (!failed) setStatus("Voice input finished. Review your text.");
    };
    try {
      active.start(); setListening(true);
      setStatus("Listening… Speak now. Tap stop when finished.");
    } catch {
      cancel(); setListening(false); setStatus("Voice input could not start. You can still type.");
    }
  }

  return <div className="space-y-1.5">
    <div className="relative [&_input]:pr-12 [&_textarea]:pr-12">
      {children}
      <Button type="button" size="icon" variant={listening ? "soft" : "ghost"} disabled={disabled || !supported}
        className={`absolute right-0.5 top-0.5 h-8 w-10 ${listening ? "motion-safe:animate-pulse" : ""}`}
        aria-label={listening ? `Stop voice input for ${field}` : `Speak ${field}`} aria-pressed={listening}
        title={supported ? (listening ? "Stop listening" : "Tap to speak") : "Voice unavailable here. Use typing or your keyboard microphone."}
        onClick={toggle}>{listening ? <Square /> : <Mic />}</Button>
    </div>
    <p role="status" className="break-words text-xs text-muted-foreground">{status || (supported ? "Type or tap the mic to speak." : "Type here, or use your keyboard's microphone.")}</p>
  </div>;
}