import {
  Award,
  BellRing,
  Check,
  ChevronRight,
  Footprints,
  Glasses,
  HeartHandshake,
  ShoppingBag,
  Watch,
} from "lucide-react";
import { useState } from "react";
import { Sheet } from "./Details";
import type { Mission } from "./rewards";
import type { Mode } from "./data";
import "./family.css";

export type FamilyView = "alerts" | "rewards" | "walk" | "shop" | "devices";
interface Props {
  thai: boolean;
  completed: Mission[];
  show: (v: FamilyView) => void;
}

export function FamilyCard({
  thai,
  completed,
  show,
  mode,
  level,
}: { mode: Mode; level: number | null } & Props) {
  const copy =
    level === null
      ? thai
        ? "ไม่มีค่าฝุ่นล่าสุดจากสถานีนี้ ตรวจข้อมูลอีกครั้งก่อนวางแผนกิจกรรม"
        : "No fresh reading here. Check again before planning activities."
      : level >= 3
        ? thai
          ? "วันนี้ฝุ่นสูง ชวนผู้ใหญ่โทรหาคุณยาย แล้วลองเดินชมอ่างแก้วแบบเสมือนในบ้านด้วยกัน"
          : "Dust is high. Ask an adult to check on Grandma and try the virtual walk together indoors."
        : thai
          ? "เลือกสถานีใกล้บ้านคุณยายเพื่อรับแจ้งเตือนบนมือถือของคุณ แม้คุณยายไม่ได้ใช้มือถือ"
          : "Get alerts for the station near Grandma’s home on your phone, even if she doesn’t use one.";
  const actions = [
    ["alerts", BellRing, "Alerts", "แจ้งเตือน"],
    ["shop", ShoppingBag, "Care shop", "ของใช้"],
    ["walk", Glasses, "AR walk", "เดิน AR"],
    ["rewards", Award, "Rewards", "รางวัล"],
  ] as const;
  return (
    <section className="da-card df-card">
      <header>
        <img src={`${import.meta.env.BASE_URL}hugcoeur.png`} width={42} height={38} alt="HUGCOEUR" />
        <h2>{thai ? "ผู้ช่วย AI ดูแลครอบครัว" : "Family AI assistant"}</h2>
        <button
          type="button"
          className="df-score"
          aria-label={thai ? "ดูดาวสะสม" : "View stars"}
          onClick={() => show("rewards")}
        >
          <Award size={19} />
          {completed.length} / 4
        </button>
      </header>
      <p aria-live="polite">
        {mode === "sim" && <b>{thai ? "เหตุการณ์จำลอง · " : "Simulation · "}</b>}
        {copy}
      </p>
      <div className="df-buttons">
        {actions.map(([id, Icon, en, th]) => (
          <button type="button" key={id} onClick={() => show(id)}>
            <Icon size={22} />
            {thai ? th : en}
          </button>
        ))}
      </div>
      <button type="button" className="df-connections" onClick={() => show("devices")}>
        <Watch size={18} />
        {thai ? "เชื่อมอุปกรณ์และดูแผนพัฒนา" : "Wearable connections & roadmap"}
        <ChevronRight size={17} />
      </button>
    </section>
  );
}

export function Devices({
  thai,
  connected,
  close,
}: {
  thai: boolean;
  connected: boolean;
  close: () => void;
}) {
  return (
    <Sheet title={thai ? "ข้อมูลจากอุปกรณ์ของคุณ" : "Your wearable data"} thai={thai} close={close}>
      <p>
        {thai
          ? "แผนของเราคือให้ผู้ช่วย AI ใช้ข้อมูลกิจกรรมที่คุณอนุญาตร่วมกับค่าฝุ่นใกล้บ้าน คุณเลือกได้ว่าจะเชื่อมอุปกรณ์ใด"
          : "Our goal is to combine activity data you choose to share with air readings near home."}
      </p>
      <div className="df-device">
        <strong>Garmin Connect</strong>
        {connected ? (
          <a className="da-link" href="?view=garmin">
            {thai ? "ตั้งค่าผ่านแดชบอร์ด Garmin" : "Set up in Garmin dashboard"}
            <ChevronRight size={17} />
          </a>
        ) : (
          <small>{thai ? "ต้องเชื่อมต่อ Convex ของทีมก่อน" : "Requires the team’s Convex backend"}</small>
        )}
      </div>
      <p>
        {thai
          ? "ขณะนี้คำแนะนำ AQI ไทยใช้โปรไฟล์ที่คุณเลือกในแอป"
          : "Thai AQI advice currently uses the profile you select in Doolae."}
      </p>
      {["WHOOP", "Apple Health · HealthKit", "Google · Health Connect"].map((name) => (
        <div className="df-device" key={name}>
          <strong>{name}</strong>
          <small>{thai ? "แผนพัฒนา" : "Planned"}</small>
        </div>
      ))}
      <p className="da-caption">
        {thai
          ? "ยังไม่ได้อ่านข้อมูลจากสามบริการนี้ และไม่มีการส่งข้อมูลสุขภาพไปยังครอบครัวโดยอัตโนมัติ"
          : "These three services are not connected. Health records are never automatically shared with family."}
      </p>
    </Sheet>
  );
}

export function Rewards({
  thai,
  close,
  completed,
  grant,
  show,
  canWalk,
}: Props & { close: () => void; grant: (m: Mission) => void; canWalk: boolean }) {
  const [confirmed, confirm] = useState(false);
  const [adult, guardian] = useState(false);
  const goals = [
    [
      "family",
      HeartHandshake,
      "Check in with family",
      "ถามไถ่คนในครอบครัว",
      "Call a parent or grandparent. If you’re young, ask a trusted adult to check in with them.",
      "โทรถามไถ่พ่อแม่หรือปู่ย่าตายาย ถ้ายังเป็นเด็ก ให้บอกผู้ใหญ่ที่ไว้ใจช่วยโทรหาท่าน",
    ],
    [
      "tour",
      Glasses,
      "Visit Ang Kaew virtually",
      "ชมอ่างแก้วเสมือนจริง",
      "Explore three stops at home. This star is for exploring, not for distance walked.",
      "สำรวจ 3 จุดจากในบ้าน ได้ดาวสำหรับการเรียนรู้ แยกจากระยะเดินจริง",
    ],
    [
      "walk",
      Footprints,
      "A short walk",
      "เดินระยะสั้น",
      "Only if a walk fits your care plan and conditions are suitable. Skip it if you feel unwell.",
      "เลือกเมื่อเหมาะกับแผนดูแลของคุณและสภาพแวดล้อมเอื้ออำนวย หากไม่สบายให้ข้ามได้",
    ],
    [
      "care",
      Award,
      "A child’s care routine",
      "กิจวัตรของน้อง",
      "A parent can celebrate an agreed care task, such as a nasal rinse already recommended by a clinician. Never repeat it to earn stars.",
      "ผู้ปกครองให้ดาวเมื่อทำกิจวัตรตามแผนแล้ว เช่น ล้างจมูกเมื่อแพทย์แนะนำ ไม่ต้องทำซ้ำเพื่อรับดาว",
    ],
  ] as const;
  return (
    <Sheet title={thai ? "ดาวแห่งการดูแลวันนี้" : "Today’s care stars"} close={close} thai={thai}>
      <p className="da-caption">
        {thai
          ? "กิจกรรมละหนึ่งดาวต่อวัน เก็บเฉพาะหน้านี้ ไม่มีมูลค่าเป็นเงิน"
          : "One star per activity per day in this session. Stars have no cash value."}
      </p>
      <div className="df-stars" role="status">
        {thai ? "ได้แล้ว" : "Collected"} {completed.length} / 4
      </div>
      {goals.map(([id, Icon, en, th, desc, detail]) => (
        <section className="df-goal" key={id}>
          <h3>
            <Icon size={20} />
            {thai ? th : en}
          </h3>
          <p>{thai ? detail : desc}</p>
          {completed.includes(id) ? (
            <strong>
              <Check size={17} />
              {thai ? "ได้ดาวแล้ว" : "Star earned"}
            </strong>
          ) : id === "tour" || id === "walk" ? (
            id === "walk" && !canWalk ? (
              <small>
                {thai
                  ? "พักภารกิจเดินจริง ลองชมเส้นทางเสมือนแทนได้"
                  : "Outdoor goal paused. The virtual tour is available."}
              </small>
            ) : (
              <button type="button" className="da-primary" onClick={() => show("walk")}>
                {id === "tour"
                  ? thai
                    ? "เปิดเส้นทางเสมือน"
                    : "Open virtual tour"
                  : thai
                    ? "เปิดโหมดเดิน"
                    : "Open walk"}
              </button>
            )
          ) : (
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={id === "family" ? confirmed : adult}
                  onChange={(e) =>
                    id === "family" ? confirm(e.target.checked) : guardian(e.target.checked)
                  }
                />
                {id === "family"
                  ? thai
                    ? "ฉันได้คุยกับคนในครอบครัวแล้ว"
                    : "I checked in with my family"
                  : thai
                    ? "ฉันเป็นผู้ปกครองและยืนยันว่าน้องทำกิจวัตรตามแผนแล้ว"
                    : "As their guardian, I confirm the planned task was completed"}
              </label>
              <button
                type="button"
                className="da-primary"
                disabled={id === "family" ? !confirmed : !adult}
                onClick={() => grant(id)}
              >
                {thai ? "รับดาว" : "Collect star"}
              </button>
            </div>
          )}
        </section>
      ))}
    </Sheet>
  );
}
