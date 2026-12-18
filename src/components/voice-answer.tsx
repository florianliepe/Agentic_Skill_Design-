"use client";
import { useEffect, useRef, useState } from "react";
import { personalApiUrl } from "@/lib/sbo-client";
import { report } from "@/lib/reliability";
import type { Interview } from "./planning-intake";

type Field = keyof Interview;
type Props = {
  conversation?: {
    discovery?: boolean;
    lang: string;
    send: (audio: string, signal: AbortSignal) => Promise<void>;
  };
  token: string;
  questions: [Field, string, string, number, number][];
  onUse: (field: Field, value: number) => void;
  lock: (active: boolean) => void;
};
const german: Record<Field, string> = {
  fte: "Wie groß ist das Team in Vollzeitäquivalenten?",
  hours: "Wie viele produktive Stunden pro FTE und Monat?",
  growth: "Wie verändert sich die Nachfrage in Prozent?",
  adoption: "Wie viel Prozent der geeigneten Arbeit nutzt KI?",
  volume: "Wie viele Einheiten pro Monat?",
  minutes: "Wie viele Minuten pro Einheit?",
};
async function wav(blob: Blob) {
  const ctx = new OfflineAudioContext(1, 16000, 16000);
  const clip = await ctx.decodeAudioData(await blob.arrayBuffer());
  if (clip.duration < 0.4 || clip.duration > 12)
    throw Error("Please record a short answer between 1 and 10 seconds.");
  const samples = clip.getChannelData(0);
  const bytes = new Uint8Array(44 + samples.length * 2),
    view = new DataView(bytes.buffer);
  const text = (s: string, p: number) =>
    bytes.set(new TextEncoder().encode(s), p);
  text("RIFF", 0);
  view.setUint32(4, bytes.length - 8, true);
  text("WAVEfmt ", 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text("data", 36);
  view.setUint32(40, bytes.length - 44, true);
  let peak = 0;
  samples.forEach((v, i) => {
    peak = Math.max(peak, Math.abs(v));
    view.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, v)) * 32767, true);
  });
  if (peak < 0.004) throw Error("No speech detected. Check the microphone.");
  let data = "";
  for (let i = 0; i < bytes.length; i += 8192)
    data += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(data);
}
export function VoiceAnswer({
  token,
  questions,
  onUse,
  lock,
  conversation,
}: Props) {
  const [field, choose] = useState<Field>("fte"),
    [lang, language] = useState("de");
  const [state, set] = useState<
    "ready" | "permission" | "recording" | "recorded" | "sending" | "review"
  >("ready");
  const [message, tell] = useState(""),
    [answer, propose] = useState<{ value: number; text: string } | null>(null);
  const [seconds, count] = useState(0);
  const recording = useRef<MediaRecorder | null>(null),
    file = useRef<Blob | null>(null),
    pending = useRef<AbortController | null>(null),
    version = useRef(0);
  const question = questions.find((q) => q[0] === field)!;
  function clear() {
    version.current++;
    pending.current?.abort();
    pending.current = null;
    file.current = null;
    const r = recording.current;
    recording.current = null;
    if (r) {
      r.ondataavailable = null;
      r.onstop = null;
      r.onerror = null;
      if (r.state === "recording") r.stop();
      r.stream.getTracks().forEach((t) => t.stop());
    }
  }
  function discard(msg = "") {
    clear();
    set("ready");
    lock(false);
    tell(msg);
    propose(null);
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden)
        discard("Recording cleared when the tab was hidden.");
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      clear();
      lock(false);
    };
    // The form passes its stable state setter as lock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lock]);
  useEffect(() => {
    if (state !== "recording") return;
    const start = Date.now();
    const t = setInterval(() => {
      const elapsed = Date.now() - start;
      count(Math.floor(elapsed / 1000));
      if (elapsed >= 10000 && recording.current?.state === "recording")
        recording.current.stop();
    }, 200);
    return () => clearInterval(t);
  }, [state]);
  async function start() {
    if (
      !navigator.mediaDevices?.getUserMedia ||
      !window.MediaRecorder ||
      !window.OfflineAudioContext
    ) {
      tell("Recording unavailable in this browser. Type the answer below.");
      return;
    }
    clear();
    const id = version.current;
    lock(true);
    set("permission");
    tell("");
    count(0);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1 },
        video: false,
      });
      if (id !== version.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream);
      recording.current = r;
      const parts: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      r.onerror = () => {
        if (version.current === id)
          discard("Recording failed. Try again or type.");
      };
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        if (id !== version.current) return;
        recording.current = null;
        file.current = new Blob(parts, { type: r.mimeType });
        set("recorded");
      };
      r.start();
      set("recording");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (version.current === id)
        discard(
          "Microphone unavailable. Check site permissions or type the answer.",
        );
    }
  }
  async function send() {
    if (!file.current) return;
    const id = version.current;
    set("sending");
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 50000);
    try {
      const audio = await wav(file.current);
      if (id !== version.current) return;
      file.current = null;
      if (conversation) {
        await conversation.send(audio, controller.signal);
        if (id === version.current) discard();
        return;
      }
      const url = new URL(personalApiUrl);
      if (
        url.origin !== "https://eraneos-agentic-platform.azurewebsites.net" ||
        url.pathname !== "/webhook/agentic-skill-design-auth-v1"
      )
        throw Error("Voice is unavailable for this workspace.");
      const resp = await fetch(new URL("agentic-skill-design-voice-v1", url), {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, field, lang, audio }),
      });
      if (id !== version.current) return;
      if (resp.status === 401) {
        report("Expired", 401);
        return;
      }
      if (resp.status === 422)
        throw Error(
          "Unclear or invalid answer. Say one number in the requested unit or type it.",
        );
      if (!resp.ok)
        throw Error("Transcription unavailable. Try again or type.");
      const data = await resp.json();
      if (id !== version.current) return;
      if (
        data?.ok !== true ||
        data.field !== field ||
        typeof data.text !== "string" ||
        !Number.isFinite(data.value) ||
        data.value < question[3] ||
        data.value > question[4] ||
        (field !== "fte" && !Number.isInteger(data.value))
      )
        throw Error("Invalid value. Please enter the number manually.");
      propose(data);
      set("review");
    } catch (e) {
      if (version.current === id)
        discard(
          e instanceof Error && e.name === "Error"
            ? e.message
            : "Could not process this recording. Try again or type.",
        );
    } finally {
      clearTimeout(timer);
    }
  }
  return (
    <div className="voice-panel">
      <div className="wi-head">
        <strong>Voice answer</strong>
        <small>
          Optional ·{" "}
          {conversation?.discovery
            ? "one short example"
            : conversation
              ? "multiple values"
              : "one number"}{" "}
          · 10 seconds maximum
        </small>
      </div>
      <p>
        Only send aggregate information without names. Audio goes to n8n and the
        Eraneos gateway when you select Transcribe. You can discard before
        sending.
      </p>
      <div className="voice-controls">
        {!conversation && (
          <>
            <label>
              Speech language
              <select
                disabled={state !== "ready"}
                value={lang}
                onChange={(e) => {
                  language(e.target.value);
                  tell("");
                }}
              >
                <option value="de">Deutsch</option>
                <option value="en">English</option>
              </select>
            </label>
            <label>
              Question
              <select
                disabled={state !== "ready"}
                value={field}
                onChange={(e) => {
                  choose(e.target.value as Field);
                  tell("");
                }}
              >
                {questions.map(([k, q]) => (
                  <option key={k} value={k}>
                    {lang === "de" ? german[k] : q}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {state === "ready" && (
          <button type="button" className="primary" onClick={start}>
            Start recording
          </button>
        )}
        {state === "recording" && (
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (recording.current?.state === "recording")
                recording.current.stop();
            }}
          >
            Stop · {seconds}s
          </button>
        )}
        {state === "recorded" && (
          <button type="button" className="primary" onClick={send}>
            {conversation ? "Transcribe and analyse" : "Transcribe"}
          </button>
        )}
        {state !== "ready" && (
          <button type="button" className="secondary" onClick={() => discard()}>
            Discard
          </button>
        )}
      </div>
      <div role="status">
        {state === "sending"
          ? "Validating answer…"
          : state === "permission"
            ? "Waiting for microphone permission…"
            : message}
      </div>
      {answer && (
        <div className="callout">
          <p>Heard “{answer.text}”</p>
          <strong>
            {answer.value} {question[2]}
          </strong>{" "}
          <button
            type="button"
            className="secondary"
            onClick={() => {
              onUse(field, answer.value);
              discard("Added to draft. Check all answers before applying.");
            }}
          >
            Use in draft
          </button>
        </div>
      )}
    </div>
  );
}
