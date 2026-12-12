import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  Check,
  CircleCheck,
  Footprints,
  Glasses,
  LocateFixed,
  ScanLine,
  ShieldAlert,
  Square,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { bandName } from "../labels";
import { bands } from "../rules";
import { allowsDistance, goal } from "./distance";
import { Scenery } from "./Scenery";
import { useSensors } from "./useSensors";
import "./walk.css";

interface Props {
  thai: boolean;
  large: boolean;
  level: number | null;
  sim: boolean;
  onFinish: (preview: boolean) => void;
  close: () => void;
}

export default function Walk({ thai, large, level, sim, onFinish, close }: Props) {
  const t = (en: string, th: string) => (thai ? th : en);
  const metres = t("m", "ม.");
  const id = useId();
  const modal = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState(0);
  const [finished, setFinished] = useState<"preview" | "walk" | null>(null);
  const [glasses, setGlasses] = useState(true);
  const allowed = allowsDistance(level, sim);
  const { activity, notice, metres: distance, stop, camera, measure, video } = useSensors(allowed);
  const cameraOn = activity === "camera" || activity === "opening";
  const walking = allowed && (activity === "tracking" || activity === "locating");
  const reached = allowed && activity === "complete";
  const real = walking || reached || finished === "walk";
  const stage = real ? (reached || finished ? 2 : distance >= goal / 2 ? 1 : 0) : preview;
  const zone = level === null ? undefined : bands[level];
  const mode = sim
    ? t("Simulated", "ค่าจำลอง")
    : zone
      ? t("Live station", "ข้อมูลสดจากสถานี")
      : t("No fresh reading", "ไม่มีค่าล่าสุด");
  const scenes = [
    {
      name: t("Ang Kaew Reservoir", "ริมอ่างแก้ว"),
      text: t(
        "Find the white duck beside the jetty. Look for the rings it leaves on the water.",
        "ลองหาตัวเป็ดสีขาวข้างท่าน้ำ แล้วสังเกตวงคลื่นรอบตัวเป็ด",
      ),
    },
    {
      name: t("Under the rain tree", "ใต้ร่มจามจุรี"),
      text: t(
        "Take a moment by the bench. Notice how the canopy frames the lake.",
        "ลองพักสายตาที่ม้านั่ง แล้วมองผืนน้ำผ่านร่มไม้",
      ),
    },
    {
      name: t("Doi Suthep in bloom", "ดอกไม้กับวิวดอยสุเทพ"),
      text: t(
        "Look past the flowers to the golden chedi above the hills.",
        "มองผ่านดอกไม้ไปยังพระธาตุสีทองบนดอยสุเทพ",
      ),
    },
  ];
  const notices = {
    camera: t(
      "Camera unavailable. Check camera permission or use the illustration.",
      "เปิดกล้องไม่ได้ ลองตรวจสิทธิ์กล้องหรือดูภาพประกอบแทน",
    ),
    position: t(
      "Location unavailable. Check location permission or use the preview.",
      "ใช้ตำแหน่งไม่ได้ ลองตรวจสิทธิ์ตำแหน่งหรือดูตัวอย่างแทน",
    ),
    accuracy: t("Weak location signal. Distance is paused.", "สัญญาณตำแหน่งไม่ชัด หยุดนับระยะชั่วคราว"),
    hidden: t("Session stopped while the page was hidden.", "จบการใช้งานเซ็นเซอร์เมื่อออกจากหน้าจอ"),
  };
  useEffect(() => {
    const dialog = modal.current;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.showModal();
    return () => {
      dialog?.close();
      document.body.style.overflow = before;
    };
  }, []);
  const exit = () => {
    stop();
    close();
  };
  function view(index: number) {
    if (cameraOn) stop();
    setPreview(index);
    modal.current?.scrollTo({ top: 0, behavior: "instant" });
  }
  function finish(virtual: boolean) {
    if (finished || (!virtual && !reached)) return;
    stop();
    setFinished(virtual ? "preview" : "walk");
    onFinish(virtual);
  }
  const cameraLabel = cameraOn ? t("Stop camera", "ปิดกล้อง") : t("Use camera", "เปิดกล้อง");
  const viewLabel = t("Glasses preview", "ตัวอย่างแว่น AR");
  const sceneName = finished
    ? t("Complete", "เสร็จแล้ว")
    : walking
      ? t("Eyes on your path", "มองทางขณะเดิน")
      : reached
        ? t("Distance reached", "ครบระยะแล้ว")
        : scenes[stage].name;
  const snapshot = !zone && !sim;
  return (
    <dialog
      className="dw-walk"
      data-large={large}
      ref={modal}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        exit();
      }}
    >
      <header className="dw-top">
        <div>
          <Footprints aria-hidden />
          <h2 id={id}>{t("Ang Kaew walk", "เดินชมอ่างแก้ว")}</h2>
          <small>CMU</small>
        </div>
        <button type="button" aria-label={t("Close", "ปิด")} onClick={exit}>
          <X size={22} />
        </button>
      </header>
      <main className="dw-body">
        <div className="dw-visual">
          <div className="dw-frame" data-shade={!allowed}>
            <Scenery level={level ?? -1} stage={stage} />
            <video
              ref={video}
              hidden={activity !== "camera"}
              playsInline
              muted
              aria-label={t("Camera overlay", "ภาพซ้อนบนกล้อง")}
            />
            <div className="dw-overlay">
              <span>
                <ScanLine size={17} />
                {activity === "camera"
                  ? t("Camera · stationary", "กล้อง · หยุดนิ่ง")
                  : real
                    ? t("Illustration", "ภาพประกอบ")
                    : t("Indoor preview", "ตัวอย่างในร่ม")}
              </span>
              {glasses && (
                <div className="dw-lens">
                  <div>
                    <Glasses size={17} />
                    {viewLabel}
                  </div>
                  <b>
                    <i style={{ background: zone?.hue ?? "#bac9da" }} />
                    {zone ? `${t("Thai AQI", "AQI ไทย")} · ${bandName(level ?? -1, thai)}` : mode}
                  </b>
                  {zone && <small>{mode}</small>}
                </div>
              )}
            </div>
          </div>
          {!finished && !real && (
            <div className="dw-viewtools">
              <button type="button" aria-pressed={glasses} onClick={() => setGlasses(!glasses)}>
                <Glasses size={20} />
                {viewLabel}
              </button>
              <button
                type="button"
                aria-pressed={cameraOn}
                onClick={() => {
                  if (cameraOn) {
                    stop();
                    return;
                  }
                  setGlasses(true);
                  void camera();
                }}
              >
                {cameraOn ? <CameraOff size={18} /> : <Camera size={18} />}
                {cameraLabel}
              </button>
            </div>
          )}
          {!finished && !real && (
            <p className="dw-privacy">
              {cameraOn
                ? t(
                    "Stay still. The overlay is for viewing only.",
                    "หยุดอยู่กับที่ ภาพซ้อนบนกล้องใช้ดูข้อมูลเท่านั้น ไม่ใช่ระบบนำทาง",
                  )
                : t(
                    "Use the camera only when still. Video stays on this device.",
                    "เปิดกล้องเมื่อหยุดนิ่งเท่านั้น ภาพอยู่ในอุปกรณ์นี้",
                  )}{" "}
              {glasses &&
                t("This previews a future glasses display.", "แนวคิดสำหรับแว่นในอนาคต ยังไม่ได้เชื่อมต่อแว่น")}
            </p>
          )}
        </div>
        <section className="dw-controls" aria-label={t("Walk controls", "ตัวเลือกการเดิน")}>
          {!finished && (
            <div className="dw-alert" data-shade={!allowed}>
              {!allowed ? <ShieldAlert size={20} /> : <LocateFixed size={20} />}
              <div>
                <b>
                  {!allowed
                    ? t("Indoor preview only", "ดูตัวอย่างในร่มเท่านั้น")
                    : `${t("Live station", "สถานีรายงานสด")} · ${bandName(level ?? -1, thai)}`}
                </b>
                <p>
                  {sim
                    ? t(
                        "Simulated pollution. Outdoor distance is off.",
                        "กำลังจำลองฝุ่นสูง จึงปิดการวัดระยะกลางแจ้ง",
                      )
                    : snapshot
                      ? t(
                          "No recent station reading. Distance tracking is off.",
                          "ไม่มีข้อมูลล่าสุดจากสถานี จึงปิดการวัดระยะ",
                        )
                      : !allowed
                        ? t(
                            "Air pollution is high. Outdoor distance is off.",
                            "ฝุ่นอยู่ในระดับสูง จึงปิดการวัดระยะกลางแจ้ง",
                          )
                        : t(
                            "Your selected station may differ from conditions here.",
                            "ค่าของสถานีที่เลือกอาจต่างจากอากาศ ณ จุดที่คุณอยู่",
                          )}
                </p>
              </div>
            </div>
          )}
          <div className="dw-copy" aria-live="polite">
            <small>
              {real
                ? t("Estimated distance", "ระยะทางโดยประมาณ")
                : `${t("Illustrated stop", "ภาพจำลองจุดชมวิว")} ${stage + 1} / 3`}
            </small>
            <h3>{sceneName}</h3>
            {finished ? (
              <p>
                {finished === "preview"
                  ? t(
                      "You explored all three views. No walk or distance was recorded.",
                      "ชมครบทั้งสามภาพแล้ว ไม่มีการบันทึกการเดินหรือระยะทางจริง",
                    )
                  : t(
                      "Your device estimated 60 m. Location tracking has stopped.",
                      "อุปกรณ์ประเมินว่าเดินครบ 60 ม. แล้ว ปิดการติดตามตำแหน่งแล้ว",
                    )}
              </p>
            ) : real ? (
              <p>
                {reached
                  ? t(
                      "Location is off. Stop in a clear spot before checking the screen.",
                      "ปิดตำแหน่งแล้ว หยุดในจุดที่ไม่มีสิ่งกีดขวางก่อนดูหน้าจอ",
                    )
                  : activity === "locating"
                    ? t("Waiting for a location fix…", "กำลังรอตำแหน่ง…")
                    : t(
                        "Keep the phone down. Stop before looking at the screen.",
                        "ลดโทรศัพท์ลงและหยุดเดินก่อนดูหน้าจอ",
                      )}
              </p>
            ) : (
              <p>
                {activity === "opening"
                  ? t("Waiting for camera permission…", "กำลังรออนุญาตใช้กล้อง…")
                  : cameraOn
                    ? t(
                        "The glasses preview shows station information over your camera view.",
                        "เปิดตัวอย่างแว่น AR เพื่อดูข้อมูลจากสถานีซ้อนบนภาพกล้อง",
                      )
                    : scenes[stage].text}
              </p>
            )}
          </div>
          <div className="dw-progress" aria-hidden="true">
            {[0, goal / 2, goal].map((mark, i) => (
              <span key={mark} data-active={stage >= i}>
                <i />
                {mark} {metres}
              </span>
            ))}
          </div>
          <p className="dw-caption">
            {real
              ? `${finished ? goal : distance} / ${goal} ${metres}`
              : t(
                  "Example distances only. No real route or directions.",
                  "ระยะทางสมมุติ ไม่ใช่เส้นทางจริงหรือคำแนะนำการเดิน",
                )}
          </p>
          {notice && (
            <p role="status" className="dw-notice">
              {notices[notice]}
            </p>
          )}
          <div className="dw-actions">
            {finished ? (
              <button type="button" className="dw-primary" onClick={exit}>
                <CircleCheck size={20} />
                {t("Done", "เสร็จสิ้น")}
              </button>
            ) : real ? (
              reached ? (
                <button type="button" className="dw-primary" onClick={() => finish(false)}>
                  <Check size={20} />
                  {t("Finish walk", "จบการเดิน")}
                </button>
              ) : (
                <button type="button" onClick={() => stop()}>
                  <Square size={17} />
                  {t("Stop tracking", "หยุดวัดระยะ")}
                </button>
              )
            ) : (
              <>
                {preview > 0 && (
                  <button
                    type="button"
                    aria-label={t("Previous view", "ภาพก่อนหน้า")}
                    onClick={() => view(preview - 1)}
                  >
                    <ArrowLeft size={21} />
                  </button>
                )}
                <button
                  type="button"
                  className="dw-primary"
                  onClick={() => (preview === 2 ? finish(true) : view(preview + 1))}
                >
                  {preview === 2 ? t("Finish preview", "จบตัวอย่าง") : t("Next view", "ภาพถัดไป")}
                  <ArrowRight size={20} />
                </button>
              </>
            )}
          </div>
          {!finished && allowed && !cameraOn && !real && (
            <div className="dw-location">
              <button type="button" onClick={measure}>
                <LocateFixed size={19} />
                {t("Use location to measure 60 m", "ใช้ตำแหน่งวัดระยะ 60 ม.")}
              </button>
              <p>
                {t(
                  "Optional estimate on this device. Coordinates stay in memory only until you stop or hide the app.",
                  "เลือกวัดระยะโดยประมาณในเครื่องได้ พิกัดอยู่ในหน่วยความจำจนกว่าจะหยุดหรือซ่อนแอป",
                )}
              </p>
            </div>
          )}
          {!finished && (
            <p className="dw-safe">
              {t(
                "Stop before viewing. Keep clear of obstacles and water. Children should stay with an adult.",
                "หยุดก่อนดูหน้าจอ ระวังสิ่งกีดขวางและอยู่ห่างริมน้ำ เด็กควรมีผู้ใหญ่ดูแล",
              )}
            </p>
          )}
        </section>
      </main>
    </dialog>
  );
}
