import { useState } from "react";
import { ArrowUpRight, ShieldCheck, BookOpenCheck, Settings2 } from "lucide-react";
import { profileLabel, activityLabel, modeLabel } from "./labels";
import type { Mode, Value } from "./data";
import type { Preferences, PreferenceStatus } from "./usePrefs";
import { Emergency } from "./Details";
interface Props {
  prefs: Preferences;
  status: PreferenceStatus;
  connected: boolean;
  mode: Mode;
  reading?: Value;
  reset: () => void;
  update: (patch: Partial<Preferences>) => void;
}

export default function Settings({ prefs, status, connected, reading, mode, reset, update }: Props) {
  const { thai, large, consent, progress } = prefs;
  const [check, ask] = useState(false);
  const labels = {
    guest: ["Guest · This device", "ผู้เยี่ยมชม · อุปกรณ์นี้"],
    syncing: ["Connecting to Convex", "กำลังเชื่อมต่อ Convex"],
    synced: ["Encrypted · Convex", "เข้ารหัสแล้ว · Convex"],
    offline: ["Sync unavailable", "ซิงก์ไม่ได้ชั่วคราว"],
  };
  return (
    <div className="da-settings">
      <div>
        <section className="da-card">
          <h2>
            <Settings2 size={21} />
            {thai ? "ตั้งค่าการแสดงผล" : "Display settings"}
          </h2>
          <div className="da-setting">
            {thai ? "ภาษา" : "Language"}
            <button type="button" onClick={() => update({ thai: !thai })}>
              {thai ? "Switch to English" : "เปลี่ยนเป็นภาษาไทย"}
            </button>
          </div>
          <div className="da-setting">
            {thai ? "ตัวอักษรใหญ่ 119%" : "Large text · 119%"}
            <button type="button" aria-pressed={large} onClick={() => update({ large: !large })}>
              {large ? (thai ? "เปิด" : "On") : thai ? "ปิด" : "Off"}
            </button>
          </div>
        </section>
        <section className="da-card">
          <h2>
            <ShieldCheck size={21} />
            {thai ? "โปรไฟล์และความเป็นส่วนตัว" : "Profile & privacy"}
          </h2>
          <p className="da-overline">{labels[status][thai ? 1 : 0]}</p>
          <p>
            {profileLabel(prefs)} · {activityLabel(prefs.activity, thai)}
          </p>
          <p>
            {consent
              ? thai
                ? "อนุญาตให้ใช้ปัจจัยสุขภาพที่เลือกแล้ว"
                : "Selected health factors enabled with consent."
              : thai
                ? "ไม่ได้เปิดใช้ปัจจัยสุขภาพ"
                : "No sensitive health factors enabled."}
          </p>
          <p className="da-muted">
            {thai
              ? "เมื่อซิงก์ได้ แอปจะเข้ารหัสโปรไฟล์ก่อนบันทึกใน Convex หากใช้งานแบบผู้เยี่ยมชม แอปจะจำภาษา ขนาดตัวอักษร กิจกรรม และคะแนนบนอุปกรณ์นี้ แต่จะลืมปัจจัยสุขภาพเมื่อโหลดหน้าใหม่"
              : "Profiles are encrypted before Convex sync. In device-only mode, language, text size, activity and quiz progress stay on this browser. Health factors clear on reload."}
          </p>
          {consent && (
            <button type="button" onClick={() => update({ profile: [], consent: false })}>
              {thai ? "ถอนความยินยอมและล้างปัจจัย" : "Withdraw consent & clear factors"}
            </button>
          )}
          {check ? (
            <div className="da-options">
              <p>{thai ? "ล้างข้อมูลและคะแนนของโปรไฟล์นี้หรือไม่" : "Clear this profile and quiz progress?"}</p>
              <button
                type="button"
                onClick={() => {
                  reset();
                  ask(false);
                }}
              >
                {thai ? "ยืนยันล้างข้อมูล" : "Confirm reset"}
              </button>
              <button type="button" onClick={() => ask(false)}>
                {thai ? "ยกเลิก" : "Cancel"}
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => ask(true)}>
              {thai ? "รีเซ็ตโปรไฟล์และคะแนน" : "Reset profile & progress"}
            </button>
          )}
        </section>
      </div>
      <div>
        <section className="da-card">
          <h2>
            <BookOpenCheck size={21} />
            {thai ? "ประวัติและความคืบหน้า" : "History & progress"}
          </h2>
          <p>
            {thai ? "ตอบถูก" : "Correct answers"} <strong>{progress} / 2</strong>
          </p>
          <p>
            {modeLabel(mode, thai)} · {reading?.id} {reading?.date} {reading?.time}
          </p>
          <h3>Garmin Health · AQICN</h3>
          <p>
            {thai
              ? "หน้าข้อมูลสุขภาพและ US AQI แยกจาก AQI ไทย"
              : "Wearable history and US AQI are separate from Thai AQI."}
          </p>
          {connected ? (
            <a className="da-link" href="?view=garmin">
              {thai ? "เปิดแดชบอร์ดเดิม" : "Open Garmin & AQICN dashboard"} <ArrowUpRight size={18} />
            </a>
          ) : (
            <p className="da-caption">
              {thai
                ? "ต้องเชื่อมต่อ Convex ของทีมจึงจะเปิด Garmin ได้"
                : "Garmin requires the team’s Convex connection."}
            </p>
          )}
        </section>
        <section className="da-card">
          <h2>{thai ? "แหล่งข้อมูลและข้อจำกัดทางการแพทย์" : "Data sources & clinical disclaimer"}</h2>
          <p>
            {thai
              ? "ใช้เพื่อการป้องกันและให้ความรู้เท่านั้น แอปไม่วินิจฉัยโรคหรือสั่งยา หากหายใจลำบากรุนแรง โทร 1669 ทันที"
              : "For preventive education only. Doolae does not diagnose or prescribe. For severe breathing difficulty in Thailand, call 1669 immediately."}
          </p>
          <Emergency thai={thai} />
          <p>
            {thai
              ? "เมื่อขอคำอธิบาย ระบบใช้ Grok และ Exa หากเชื่อมต่อได้ เมื่อกดฟังจะใช้ ElevenLabs หรือเสียงของอุปกรณ์ ระบบไม่ส่งชื่อ อีเมล หรือเบอร์โทรไปยังบริการเหล่านี้"
              : "Explanations use Grok and Exa when connected. Read-aloud uses ElevenLabs or your device. These services receive no name, phone number or email."}
          </p>
          <a className="da-link" target="_blank" rel="noreferrer" href="https://air4thai.pcd.go.th/">
            Air4Thai · {thai ? "กรมควบคุมมลพิษ" : "Thai Pollution Control Department"}
          </a>
          <a
            className="da-link"
            target="_blank"
            rel="noreferrer"
            href="https://www.anamai.moph.go.th/th/news-anamai/44896"
          >
            {thai ? "กรมอนามัย · ห้องปลอดฝุ่น" : "Department of Health · Clean indoor air"}
          </a>
          <a
            className="da-link"
            target="_blank"
            rel="noreferrer"
            href="https://www.who.int/news-room/questions-and-answers/item/air-pollution-personal-interventions-and-risk-communication"
          >
            WHO · {thai ? "การลดสัมผัสฝุ่น" : "Reducing air pollution exposure"}
          </a>
          <a className="da-link" target="_blank" rel="noreferrer" href="https://open-meteo.com/">
            Open-Meteo · {thai ? "อุณหภูมิและความชื้น" : "Temperature and humidity"}
          </a>
        </section>
      </div>
    </div>
  );
}
