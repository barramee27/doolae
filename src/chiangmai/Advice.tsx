import { useEffect, useRef, useState } from "react";
import { ChevronDown, ExternalLink, Square, Volume2, Clock3 } from "lucide-react";
import type { Preferences } from "./usePrefs";
import { profileLabel, activityLabel } from "./labels";
import { plan } from "./rules";
import { thaiPlan } from "./plan-th";
import { Gate } from "./Landmarks";

interface Details {
  explanation: string;
  adjustment: string;
  sources: { title: string; url: string }[];
  grok: boolean;
  exa: boolean;
}

function post(path: string, body: string, signal: AbortSignal) {
  return fetch(`/api/${path}`, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" },
    body,
    signal,
  });
}

function Rationale({ body, thai }: { body: string; thai: boolean }) {
  const [open, toggle] = useState(false);
  const [answer, show] = useState<Details | null>(null);
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (!open || answer) return;
    const controller = new AbortController();
    const { signal } = controller;
    fail(false);
    post("explain", body, signal)
      .then(async (r) => {
        if (!r.ok) throw Error();
        const a: Details = await r.json();
        if (!Array.isArray(a.sources)) throw Error();
        if (!signal.aborted) show(a);
      })
      .catch(() => {
        if (!signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [open, body, answer]);
  return (
    <div className="da-why">
      <button type="button" aria-expanded={open} onClick={() => toggle(!open)}>
        {thai ? "ทำไมคำแนะนำของฉันถึงต่างออกไป" : "Why this advice differs for you"}
        <ChevronDown size={18} />
      </button>
      {open && (
        <div aria-live="polite">
          {failed ? (
            <p>
              {thai
                ? "เปิดคำอธิบายเพิ่มเติมไม่ได้ ลองอีกครั้งเมื่อเชื่อมต่ออินเทอร์เน็ต"
                : "Extra context is unavailable. Reopen when connected."}
            </p>
          ) : answer ? (
            <>
              <p>{answer.explanation}</p>
              <strong>{answer.adjustment}</strong>
              <p className="da-caption">
                {answer.grok ? "Grok AI" : thai ? "คำอธิบายที่เตรียมไว้" : "Built-in explanation"} ·{" "}
                {answer.exa ? "Exa" : thai ? "แหล่งข้อมูลที่คัดไว้" : "Curated sources"}
              </p>
              {answer.sources.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
                  {s.title} <ExternalLink size={15} />
                </a>
              ))}
            </>
          ) : thai ? (
            "กำลังเปิดแหล่งข้อมูล…"
          ) : (
            "Checking sources…"
          )}
        </div>
      )}
    </div>
  );
}

function Listen({ thai, text, body }: { thai: boolean; text: string; body: string }) {
  const release = useRef<(() => void) | null>(null);
  const [status, set] = useState<"idle" | "wait" | "eleven" | "device" | "error">("idle");
  const active = ["wait", "eleven", "device"].includes(status);
  useEffect(() => () => release.current?.(), []);
  async function play() {
    if (active) {
      release.current?.();
      set("idle");
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    let element: HTMLAudioElement | undefined;
    let speech: SpeechSynthesisUtterance | undefined;
    const stop = () => {
      controller.abort();
      if (element) {
        element.pause();
        URL.revokeObjectURL(element.src);
      }
      if (speech) window.speechSynthesis.cancel();
      release.current = null;
    };
    release.current = stop;
    const finish = (failed = false) => {
      if (!signal.aborted) {
        stop();
        set(failed ? "error" : "idle");
      }
    };
    set("wait");
    const fallback = () => {
      if (signal.aborted) return;
      if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
        finish(true);
        return;
      }
      try {
        speech = new SpeechSynthesisUtterance(text);
        speech.lang = thai ? "th-TH" : "en-US";
        speech.rate = 0.92;
        speech.onend = () => finish();
        speech.onerror = () => finish(true);
        set("device");
        window.speechSynthesis.speak(speech);
      } catch {
        finish(true);
      }
    };
    try {
      const info = await fetch("/api/voice", { signal, credentials: "omit" });
      if (!info.ok || !(await info.json()).available) {
        fallback();
        return;
      }
      const response = await post("voice", body, signal);
      if (!response.ok || !response.headers.get("content-type")?.includes("audio/mpeg")) {
        fallback();
        return;
      }
      const audio = await response.blob();
      if (signal.aborted) return;
      element = new Audio(URL.createObjectURL(audio));
      element.onended = () => finish();
      set("eleven");
      await element.play();
    } catch {
      fallback();
    }
  }
  return (
    <div className="da-listen">
      <button type="button" className="da-primary" onClick={play}>
        {active ? <Square size={17} /> : <Volume2 size={19} />}
        {active ? (thai ? "หยุด" : "Stop") : thai ? "ฟังคำแนะนำ" : "Read aloud"}
      </button>
      <small role="status">
        {status === "idle"
          ? ""
          : status === "wait"
            ? thai
              ? "กำลังเตรียมเสียง"
              : "Preparing audio…"
            : status === "device"
              ? thai
                ? "เสียงจากอุปกรณ์"
                : "Device voice"
              : status === "eleven"
                ? "ElevenLabs"
                : thai
                  ? "อุปกรณ์นี้ไม่มีเสียงอ่านที่พร้อมใช้"
                  : "No voice available on this device"}
      </small>
    </div>
  );
}

interface Props {
  prefs: Preferences;
  level: number | null;
  sim: boolean;
  compact?: boolean;
}
function ActivePlan({ prefs, level, compact }: Omit<Props, "level" | "sim"> & { level: number }) {
  const { thai, activity, profile, consent } = prefs;
  const { headline, step, note } = plan(level, activity, profile);
  const local = thai ? thaiPlan : (s: string) => s;
  const body = JSON.stringify({ level, activity, profile, consent, thai });
  const text = [local(headline) + (thai ? "" : "."), local(step), local(note)].join(" ");
  return (
    <div aria-live="polite">
      <h3>{local(headline)}</h3>
      <p>{local(step)}</p>
      {(profile.length > 0 || level >= 2) && <p className="da-muted">{local(note)}</p>}
      {!compact && (
        <>
          <Listen thai={thai} body={body} text={text} />
          <Rationale body={body} thai={thai} />
        </>
      )}
    </div>
  );
}

export default function Advice({ prefs, level, sim, compact = false }: Props) {
  const { thai } = prefs;
  return (
    <article className={compact ? "da-advice da-compact" : "da-card da-advice"}>
      <header>
        <h2>
          {sim
            ? thai
              ? "คำแนะนำในสถานการณ์จำลอง"
              : "For you in this scenario"
            : thai
              ? "สำหรับคุณวันนี้"
              : "For you today"}
        </h2>
        {!compact && <Gate />}
      </header>
      <div className="da-advice-body">
        <p className="da-overline">
          {profileLabel(prefs)} · {activityLabel(prefs.activity, thai)}
        </p>
        {level === null ? (
          <p className="da-paused">
            <Clock3 size={20} />
            {thai
              ? "พักคำแนะนำไว้จนกว่าจะมีค่าปัจจุบันจากสถานีที่อายุไม่เกิน 2 ชั่วโมง"
              : "Advice paused. A live reading from the last two hours is needed."}
          </p>
        ) : (
          <ActivePlan
            key={[sim, level, thai, prefs.activity, ...prefs.profile].join("-")}
            prefs={prefs}
            level={level}
            compact={compact}
          />
        )}
      </div>
    </article>
  );
}
