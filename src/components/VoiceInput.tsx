import { useEffect, useRef, useState, type ReactNode } from "react";
import { Mic, Square } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { startVoice, type Recognition } from "@/lib/voice-session";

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
  const session = useRef<ReturnType<typeof startVoice> | null>(null);
  const current = useRef({ value, onChange });
  current.current = { value, onChange };

  function cancel() { session.current?.cancel(); session.current = null; }
  useEffect(() => {
    const browser = window as SpeechWindow;
    setSupported(window.isSecureContext && Boolean(browser.SpeechRecognition ?? browser.webkitSpeechRecognition));
    return cancel;
  }, []);
  useEffect(() => {
    if (disabled) { cancel(); setListening(false); setStatus(""); }
  }, [disabled]);

  function toggle() {
    if (session.current) { session.current.stop(); return; }
    const browser = window as SpeechWindow;
    const Constructor = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Constructor || disabled) return;
    try {
      session.current = startVoice({
        create: () => new Constructor(), continuous: !/Android/i.test(navigator.userAgent), maxLength,
        getValue: () => current.current.value, setValue: (v) => { current.current.value = v; current.current.onChange(v); },
        onStatus: setStatus, onEnd: () => { session.current = null; setListening(false); },
      });
      setListening(true);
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