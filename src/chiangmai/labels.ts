import type { Mode } from "./data";
import { bands, type Condition, type Activity } from "./rules";
import type { Preferences } from "./usePrefs";

export function modeLabel(mode: Mode, thai: boolean) {
  if (mode === "sim") return thai ? "จำลองฝุ่นสูง" : "Simulated high pollution";
  if (mode === "snapshot") return thai ? "ข้อมูลย้อนหลัง" : "Archived snapshot";
  return thai ? "ข้อมูลสด Air4Thai" : "Live Air4Thai";
}
export function conditionLabel(key: Condition | "healthy", thai: boolean) {
  const names = {
    healthy: ["Healthy adult", "ผู้ใหญ่สุขภาพดี"],
    older: ["Elderly (60+)", "อายุ 60 ปีขึ้นไป"],
    asthma: ["Asthma", "หอบหืด"],
    pregnant: ["Pregnant", "ตั้งครรภ์"],
    lung: ["COPD", "ปอดอุดกั้นเรื้อรัง"],
    heart: ["Cardiovascular", "โรคหัวใจและหลอดเลือด"],
  };
  return names[key][thai ? 1 : 0];
}
export function profileLabel({ profile, thai }: Preferences) {
  return profile.length
    ? profile.map((key) => conditionLabel(key, thai)).join(" + ")
    : conditionLabel("healthy", thai);
}
export function activityLabel(key: Activity, thai: boolean) {
  return {
    run: ["Running", "วิ่ง"],
    trip: ["Travel / errands", "เดินทาง"],
    work: ["Outdoor work", "งานกลางแจ้ง"],
  }[key][thai ? 1 : 0];
}
export function bandName(level: number, thai: boolean) {
  if (level < 0) return thai ? "ไม่มีข้อมูล" : "No station data";
  return thai
    ? ["ดีมาก", "ดี", "ปานกลาง", "เริ่มมีผลกระทบต่อสุขภาพ", "มีผลกระทบต่อสุขภาพ"][level]
    : bands[level].name;
}
export function stamp(now: number, thai: boolean) {
  return `${new Intl.DateTimeFormat(thai ? "th-TH" : "en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now)} ICT`;
}
