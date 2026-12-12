import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Footprints,
  Maximize2,
  Minimize2,
  Glasses,
  Info,
  Landmark,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  Waves,
  X,
} from "lucide-react";
import { Mark } from "../Landmarks";
import type { Zone } from "./types";
import { walker, initial, type Walker } from "./walker";
import "./walk-vr.css";

const choices = [
  ["lake", Waves, "Ang Kaew", "อ่างแก้ว", "Ang Kaew Reservoir", "อ่างเก็บน้ำอ่างแก้ว"],
  ["campus", Landmark, "CMU", "มช.", "Chiang Mai University", "มหาวิทยาลัยเชียงใหม่"],
  ["temple", Mountain, "Doi Suthep", "ดอยสุเทพ", "Wat Phra That Doi Suthep", "วัดพระธาตุดอยสุเทพ"],
] as const;

export default function WalkVR({
  startThai = true,
  standalone = false,
}: {
  startThai?: boolean;
  standalone?: boolean;
}) {
  const [thai, setThai] = useState(startThai);
  const [state, setState] = useState(initial);
  const [full, setFull] = useState(false);
  const [capable, enable] = useState(false);
  const [fault, error] = useState<"vr" | "map" | null>(null);
  const [attempt, retry] = useState(0);
  const [ready, finish] = useState(false);
  const [mode, panel] = useState<"help" | "vr" | null>(null);
  const host = useRef<HTMLDivElement>(null),
    frame = useRef<HTMLDivElement>(null),
    dial = useRef<HTMLSpanElement>(null),
    handle = useRef<HTMLSpanElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const engine = useRef<Walker | null>(null);
  const t = (en: string, th: string) => (thai ? th : en);
  const choice = choices.find((c) => c[0] === state.zone) ?? choices[0];
  // biome-ignore lint/correctness/useExhaustiveDependencies: allow reinitialization after a lost context.
  useEffect(() => {
    if (!host.current) return;
    const abort = new AbortController();
    const signal = abort.signal;
    finish(false);
    error(null);
    walker(host.current, signal, {
      status: setState,
      compass: (y) => {
        if (dial.current) dial.current.style.transform = `rotate(${y}rad)`;
      },
      xr: enable,
      failure: (f) => {
        error(f);
        if (f === "vr") panel("vr");
      },
    })
      .then((api) => {
        if (signal.aborted) {
          api.dispose();
          return;
        }
        engine.current = api;
        finish(true);
      })
      .catch(() => {
        if (!signal.aborted) error("map");
      });
    const sync = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync, { signal });
    return () => {
      abort.abort();
      engine.current?.dispose();
      engine.current = null;
    };
  }, [attempt]);
  useEffect(() => {
    engine.current?.pause(mode !== null);
    if (mode && !dialog.current?.open) dialog.current?.showModal();
    if (!mode && dialog.current?.open) dialog.current.close();
  }, [mode]);
  const visit = (zone: Zone) => engine.current?.visit(zone);
  function moveStick(e: React.PointerEvent<HTMLFieldSetElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.x - rect.width / 2,
      z = e.clientY - rect.y - rect.height / 2;
    const max = rect.width * 0.32;
    const scale = Math.max(max, Math.hypot(x, z));
    const u = x / scale,
      v = z / scale;
    if (handle.current) handle.current.style.transform = `translate(${u * max}px,${v * max}px)`;
    engine.current?.stick(u, v);
  }
  function release() {
    engine.current?.stick(0, 0);
    if (handle.current) handle.current.style.transform = "";
  }
  const vrLabel = state.immersive ? t("Exit VR", "ออกจาก VR") : t("Enter VR", "เข้า VR");
  function vr() {
    if (state.immersive) {
      void engine.current?.end();
      return;
    }
    if (!capable) {
      panel("vr");
      return;
    }
    error(null);
    void engine.current?.enter();
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await frame.current?.requestFullscreen();
    } catch {
      setFull(false);
    }
  }
  return (
    <div className="dv" ref={frame} lang={thai ? "th" : "en"}>
      <header className="dv-header">
        <div className="dv-brand">
          {!standalone && (
            <a className="dv-action" href="#map" aria-label={t("Back to map", "กลับไปแผนที่")}>
              <ArrowLeft />
            </a>
          )}
          <Mark /> Doolae
        </div>
        <nav aria-label={t("Places", "เลือกสถานที่")}>
          {choices.map(([zone, Icon, en, th]) => (
            <button
              type="button"
              key={zone}
              data-zone={zone}
              aria-pressed={state.zone === zone}
              disabled={!ready}
              onClick={() => visit(zone)}
            >
              <Icon />
              {t(en, th)}
            </button>
          ))}
        </nav>
        <div className="dv-tools">
          <button
            type="button"
            className="dv-action"
            aria-label={t("ภาษาไทย", "English")}
            onClick={() => setThai(!thai)}
          >
            {thai ? "EN" : "TH"}
          </button>
          <button
            type="button"
            className="dv-action"
            onClick={() => panel("help")}
            aria-label={t("How to walk", "วิธีเดิน")}
          >
            <Info />
          </button>
          {document.fullscreenEnabled && (
            <button
              type="button"
              className="dv-action dv-full"
              onClick={() => void fullscreen()}
              aria-label={t("Fullscreen", "เต็มจอ")}
            >
              {full ? <Minimize2 /> : <Maximize2 />}
            </button>
          )}
          <button type="button" className="dv-vr" disabled={!ready} onClick={vr}>
            <Glasses />
            {vrLabel}
          </button>
        </div>
      </header>
      <div className="dv-view">
        <div className="dv-field" ref={host} />
        {fault === "map" || !ready ? (
          <div className="dv-wait" role="status">
            <Mountain />
            {fault === "map" ? (
              <>
                {t("WebGL 2 and map data are required.", "ต้องใช้เบราว์เซอร์ที่รองรับ WebGL 2 และข้อมูลแผนที่")}
                <button type="button" onClick={() => retry(attempt + 1)}>
                  {t("Retry", "ลองอีกครั้ง")}
                </button>
              </>
            ) : (
              t("Preparing Chiang Mai…", "กำลังเตรียมเส้นทางเชียงใหม่…")
            )}
          </div>
        ) : (
          <>
            <div className="dv-metric">
              <Footprints />
              {state.meters} {t("m", "ม.")}
              <i />
              {t("Virtual walk", "ระยะเดินเสมือน")}
            </div>
            <button
              className="dv-reset"
              type="button"
              aria-label={t("Return to start", "กลับจุดเริ่มต้น")}
              onClick={() => engine.current?.jump(0)}
            >
              <RotateCcw />
            </button>
            <div className="dv-fade" />
            <div className="dv-description">
              <span>
                {t("CHIANG MAI", "เชียงใหม่")} &nbsp; / &nbsp; {t("VIEWPOINT", "จุดชมวิว")} {state.index + 1}{" "}
                {t("of", "จาก")} {state.total}
              </span>
              <h1 aria-live="polite">{t(choice[4], choice[5])}</h1>
              <p>
                {t(
                  "Drag to look around · Walk with the joystick or WASD",
                  "ลากเพื่อมองรอบตัว · ใช้จอยหรือ WASD เพื่อเดิน",
                )}
              </p>
            </div>
            <fieldset
              className="dv-stick"
              aria-label={t("Walk · joystick", "จอยเดิน")}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                moveStick(e);
              }}
              onPointerMove={moveStick}
              onPointerUp={release}
              onLostPointerCapture={release}
              onPointerCancel={release}
            >
              <span ref={handle} />
            </fieldset>
            <div className="dv-tour">
              <button
                type="button"
                aria-label={t("Previous viewpoint", "จุดก่อนหน้า")}
                onClick={() => engine.current?.jump(state.index - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                aria-pressed={state.auto}
                className="dv-guide"
                onClick={() => engine.current?.tour()}
              >
                {state.auto ? <Pause /> : <Play />}
                {state.auto ? t("Pause", "หยุดเดิน") : t("Guided walk", "เดินอัตโนมัติ")}
              </button>
              <button
                type="button"
                aria-label={t("Next viewpoint", "จุดถัดไป")}
                onClick={() => engine.current?.jump(state.index + 1)}
              >
                <ChevronRight />
              </button>
            </div>
            <span className="dv-compass" aria-hidden="true">
              <span ref={dial}>
                <b>N</b>
                <i />
              </span>
            </span>
          </>
        )}
      </div>
      <dialog ref={dialog} className="dv-dialog" aria-labelledby="dv-title" onClose={() => panel(null)}>
        <div className="dv-row">
          <h2 id="dv-title">
            {mode === "vr" ? t("VR headset", "แว่น VR") : t("How to walk", "วิธีเดินสำรวจ")}
          </h2>
          <button
            type="button"
            className="dv-action"
            onClick={() => panel(null)}
            aria-label={t("Close", "ปิด")}
          >
            <X />
          </button>
        </div>
        {mode === "vr" && (
          <p className="dv-tip" role="status">
            {fault === "vr"
              ? t("Could not start VR. Check headset permissions.", "เปิด VR ไม่สำเร็จ โปรดตรวจสิทธิ์บนแว่น")
              : t(
                  "This browser has no active WebXR headset. Open the HTTPS demo in a compatible headset browser, or keep exploring here in 3D.",
                  "เบราว์เซอร์นี้ยังไม่พบแว่น WebXR เปิดเดโม HTTPS ในเบราว์เซอร์บนแว่นที่รองรับ หรือเดินชมแบบ 3D บนจอนี้ได้เลย",
                )}
          </p>
        )}
        <h3>{t("On screen", "จอคอมพิวเตอร์และมือถือ")}</h3>
        <p>
          {t(
            "Drag to look around. Use the joystick, tap a path or use WASD. The left and right arrows turn. R resets your view.",
            "ลากภาพเพื่อหันมอง เลื่อนจอย แตะพื้นทางเดิน หรือใช้ WASD กดลูกศรซ้ายขวาเพื่อหัน กด R เพื่อกลับจุดเริ่มต้น",
          )}
        </p>
        <h3>{t("In VR", "เมื่อสวมแว่น VR")}</h3>
        <p>
          {t(
            "Left stick to move, right stick to turn, trigger for next view, grip for next place. Stay in a clear space.",
            "ก้านซ้ายเดิน ก้านขวาหัน ไกไปจุดชมวิวถัดไป ปุ่มจับด้านข้างเปลี่ยนสถานที่ ใช้ในพื้นที่ว่างและอยู่กับที่",
          )}
        </p>
        <p>
          {t(
            "An illustrative walk with compressed distances, not for navigation. Elevation data from Mapzen and USGS.",
            "ฉากจำลองย่อระยะทางสำหรับเดินชม ไม่ใช้เพื่อนำทาง ระดับความสูงจาก Mapzen และ USGS",
          )}
        </p>
      </dialog>
    </div>
  );
}
