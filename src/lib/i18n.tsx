import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Language = "en" | "th";

const LANG_STORAGE_KEY = "doolae_ui_lang_v1";
const LARGE_STORAGE_KEY = "doolae_ui_large_text_v1";

interface I18nContextValue {
  lang: Language;
  isThai: boolean;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  largeText: boolean;
  setLargeText: (large: boolean) => void;
  toggleLargeText: () => void;
  t: (en: string, th: string) => string;
  formatDateTime: (date: Date | number) => string;
  formatTime: (date: Date | number) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function readInitialLang(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "th" || saved === "en") return saved;
  } catch {
    // ignore storage errors
  }
  return "en";
}

function readInitialLargeText(): boolean {
  try {
    return window.localStorage.getItem(LARGE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(readInitialLang);
  const [largeText, setLargeTextState] = useState<boolean>(readInitialLargeText);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "en" ? "th" : "en");
  }, [lang, setLang]);

  const setLargeText = useCallback((next: boolean) => {
    setLargeTextState(next);
    try {
      window.localStorage.setItem(LARGE_STORAGE_KEY, String(next));
    } catch {
      // ignore
    }
  }, []);

  const toggleLargeText = useCallback(() => {
    setLargeText(!largeText);
  }, [largeText, setLargeText]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === "th"
        ? "Doolae ดูแล — ผู้ช่วย AI ดูแลสุขภาพและคุณภาพอากาศเชียงใหม่"
        : "Doolae ดูแล — Personalized Air Quality, 3D Map & Garmin Health AI";
  }, [lang]);

  const isThai = lang === "th";

  const t = useCallback(
    (en: string, th: string) => (isThai ? th : en),
    [isThai],
  );

  const formatDateTime = useCallback(
    (input: Date | number) => {
      const date = typeof input === "number" ? new Date(input) : input;
      if (isThai) {
        return `${date.toLocaleDateString("th-TH", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "Asia/Bangkok",
        })} ${date.toLocaleTimeString("th-TH", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: "Asia/Bangkok",
        })} ICT`;
      }
      return `${date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Bangkok",
      })}, ${date.toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Bangkok",
      })} ICT`;
    },
    [isThai],
  );

  const formatTime = useCallback(
    (input: Date | number) => {
      const date = typeof input === "number" ? new Date(input) : input;
      return date.toLocaleTimeString(isThai ? "th-TH" : "en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    },
    [isThai],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      isThai,
      setLang,
      toggleLang,
      largeText,
      setLargeText,
      toggleLargeText,
      t,
      formatDateTime,
      formatTime,
    }),
    [
      lang,
      isThai,
      setLang,
      toggleLang,
      largeText,
      setLargeText,
      toggleLargeText,
      t,
      formatDateTime,
      formatTime,
    ],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside <I18nProvider>");
  }
  return ctx;
}

export function translateAqiLevel(level: string, isThai: boolean): string {
  if (!isThai) return level;
  switch (level) {
    case "Good":
      return "ดี";
    case "Moderate":
      return "ปานกลาง";
    case "Unhealthy for Sensitive Groups":
      return "เริ่มมีผลกระทบต่อกลุ่มเสี่ยง";
    case "Unhealthy":
      return "มีผลกระทบต่อสุขภาพ";
    case "Very Unhealthy":
      return "มีผลกระทบสูงมาก";
    case "Hazardous":
      return "อันตราย";
    default:
      return level;
  }
}

export function translateSensitivity(
  sensitivity: "standard" | "elevated" | "high",
  isThai: boolean,
): string {
  if (!isThai) {
    return sensitivity === "high"
      ? "High"
      : sensitivity === "elevated"
        ? "Elevated"
        : "Standard";
  }
  return sensitivity === "high"
    ? "สูง"
    : sensitivity === "elevated"
      ? "ค่อนข้างไว"
      : "ปกติ";
}

export function translateConditionId(id: string, isThai: boolean): string {
  const map: Record<string, [string, string]> = {
    asthma: ["Asthma", "หอบหืด"],
    allergic_rhinitis: ["Allergic Rhinitis", "ภูมิแพ้อากาศ"],
    sensitive_lungs: ["Sensitive Airways", "ทางเดินหายใจไว"],
    copd: ["COPD", "ปอดอุดกั้นเรื้อรัง (COPD)"],
    cardiovascular: ["Cardiovascular", "โรคหัวใจและหลอดเลือด"],
    pregnancy: ["Pregnancy", "ตั้งครรภ์"],
    sinusitis: ["Sinusitis", "ไซนัสอักเสบ"],
    migraine: ["Haze Migraines", "ไมเกรนจากฝุ่นควัน"],
  };
  const pair = map[id];
  if (!pair) return id.replace(/_/g, " ");
  return isThai ? pair[1] : pair[0];
}

export function translateSymptomId(id: string, isThai: boolean): string {
  const map: Record<string, [string, string]> = {
    feeling_great: ["Feeling Great", "รู้สึกสบายดี"],
    dry_throat: ["Dry Throat", "คอแห้ง / ระคายคอ"],
    cough: ["Cough", "ไอ"],
    eye_irritation: ["Eye Irritation", "แสบตา / เคืองตา"],
    headache: ["Headache", "ปวดศีรษะ"],
    shortness_of_breath: ["Shortness of Breath", "หายใจไม่อิ่ม / เหนื่อยง่าย"],
    fatigue: ["Fatigue", "อ่อนเพลีย"],
  };
  const pair = map[id];
  if (!pair) return id.replace(/_/g, " ");
  return isThai ? pair[1] : pair[0];
}

export function translateSeverity(sev: string, isThai: boolean): string {
  if (!isThai) return sev.charAt(0).toUpperCase() + sev.slice(1);
  switch (sev) {
    case "none":
      return "ไม่มีอาการ";
    case "mild":
      return "เล็กน้อย";
    case "moderate":
      return "ปานกลาง";
    case "severe":
      return "รุนแรง";
    default:
      return sev;
  }
}

export function translateGarminContextSummary(
  text: string,
  isThai: boolean,
): string {
  if (!isThai) return text;
  if (
    text.includes("personalize air-quality alert thresholds using resting HR")
  ) {
    return "เชื่อมต่อบัญชี Garmin เพื่อปรับเกณฑ์แจ้งเตือนคุณภาพอากาศเฉพาะตัวจากอัตราการเต้นหัวใจขณะพัก, HRV, SpO2, การหายใจ และความเครียด";
  }
  const profMatch = text.match(
    /^Profile-adjusted (\w+) sensitivity \(alert above AQI (\d+)\)\. Connect Garmin for real-time biometric adaptation\.$/,
  );
  if (profMatch) {
    const sens = translateSensitivity(
      profMatch[1] as "standard" | "elevated" | "high",
      true,
    );
    return `ปรับความไวตามโปรไฟล์สุขภาพเป็นระดับ${sens} (แจ้งเตือนเมื่อ AQI เกิน ${profMatch[2]}) เชื่อมต่อ Garmin เพื่อปรับตามข้อมูลชีวภาพแบบเรียลไทม์`;
  }
  return text;
}

export function translateGarminReason(reason: string, isThai: boolean): string {
  if (!isThai) return reason;
  if (reason.includes("Garmin is not actively connected")) {
    return "ยังไม่ได้เชื่อมต่อ Garmin — ใช้เกณฑ์แจ้งเตือนมาตรฐาน (AQI 100) จนกว่าจะเชื่อมต่อ";
  }
  const ceilMatch = reason.match(/^Custom personal AQI ceiling set to (\d+)$/);
  if (ceilMatch) {
    return `ตั้งเพดานแจ้งเตือน AQI ส่วนตัวไว้ที่ ${ceilMatch[1]}`;
  }
  const spo2DipMatch = reason.match(
    /^SpO2 dipped to ([\d.]+)% \(below 94% threshold\)$/,
  );
  if (spo2DipMatch) {
    return `ค่าออกซิเจนในเลือด SpO2 ลดลงเหลือ ${spo2DipMatch[1]}% (ต่ำกว่าเกณฑ์ 94%)`;
  }
  const spo2AvgMatch = reason.match(
    /^Average SpO2 is slightly low at ([\d.]+)%$/,
  );
  if (spo2AvgMatch) {
    return `ค่าเฉลี่ย SpO2 ค่อนข้างต่ำที่ ${spo2AvgMatch[1]}%`;
  }
  const hrvMatch = reason.match(
    /^Overnight HRV \(([\d.]+) ms\) is ([\d.]+)% below recent baseline$/,
  );
  if (hrvMatch) {
    return `ค่า HRV เมื่อคืน (${hrvMatch[1]} ms) ต่ำกว่าค่าฐานล่าสุด ${hrvMatch[2]}%`;
  }
  return reason;
}
