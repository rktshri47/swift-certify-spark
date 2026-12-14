import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
export function VoiceInput({ value, onChange, maxLength, disabled = false, field }: {
  value: string; onChange: (value: string) => void; maxLength: number; disabled?: boolean; field: string;
}) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState("hi-IN");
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
    active.lang = language;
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
      if (final.trim()) {
        previous = [base, final.trim()].filter(Boolean).join(" ").slice(0, maxLength);
        current.current.value = previous;
        current.current.onChange(previous);
      }
      setStatus(interim ? `Listening: ${interim}` : "Listening…");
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
        "language-not-supported": "This voice language is unavailable. Try another language or type.",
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
      setStatus("Listening… Your browser's speech service processes your voice.");
    } catch {
      cancel(); setListening(false); setStatus("Voice input could not start. You can still type.");
    }
  }

  return <div className="space-y-1">
    <div className="flex items-center justify-end gap-2">
      {supported && <Select value={language} onValueChange={setLanguage} disabled={disabled || listening}>
        <SelectTrigger aria-label={`Voice language for ${field}`} className="h-9 w-28"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="hi-IN">हिन्दी</SelectItem><SelectItem value="en-IN">English</SelectItem></SelectContent>
      </Select>}
      <Button type="button" size="icon" variant={listening ? "soft" : "ghost"} disabled={disabled || !supported}
        aria-label={listening ? `Stop voice input for ${field}` : `Speak ${field}`} aria-pressed={listening}
        title={supported ? (listening ? "Stop listening" : "Speak — uses your browser's speech service") : "Voice unavailable here. Use typing or your keyboard microphone."}
        onClick={toggle}>{listening ? <Square /> : <Mic />}</Button>
    </div>
    {(status || !supported) && <p role="status" className="break-words text-xs text-muted-foreground">{status || "Use typing or your keyboard microphone if voice input is unavailable."}</p>}
  </div>;
}