import { useState } from "react";
import { useAction } from "convex/react";
import {
  Clock,
  Dumbbell,
  Home,
  RefreshCw,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import { useI18n } from "../lib/i18n";
import { ThaPhaeGateArt } from "./HugCoeurArtwork";

interface BriefingDoc {
  verdict: "go" | "caution" | "stay_indoors";
  headline: string;
  summary: string;
  bestWindow: string;
  maskAdvice: string;
  workoutAdvice: string;
  indoorAdvice: string;
  language: "en" | "th";
  aqiSnapshot?: number;
  stationSnapshot?: string;
  sensitivitySnapshot: string;
  model: string;
  generatedAt: number;
}

interface Props {
  userId: string;
  geminiConfigured: boolean;
  briefing: BriefingDoc | null | undefined;
}

export function AiBriefingCard({ userId, geminiConfigured, briefing }: Props) {
  const { lang, isThai, t, formatTime } = useI18n();
  const generateDailyBriefing = useAction(api.aiAgent.generateDailyBriefing);
  const [busyLang, setBusyLang] = useState<"en" | "th" | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (language: "en" | "th") => {
    setBusyLang(language);
    setError(null);
    try {
      await generateDailyBriefing({ userId, language });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("Failed to generate AI briefing.", "สร้างสรุปคำแนะนำ AI ไม่สำเร็จ"),
      );
    } finally {
      setBusyLang(null);
    }
  };

  const handleReadAloud = () => {
    if (!briefing || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const text = `${briefing.headline}. ${briefing.summary} ${briefing.maskAdvice}`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = briefing.language === "th" ? "th-TH" : "en-US";
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const verdictLabel =
    briefing?.verdict === "go"
      ? t("Clear to Go", "ออกกิจกรรมได้ปกติ")
      : briefing?.verdict === "caution"
        ? t("Moderate Caution", "ระมัดระวังปานกลาง")
        : t("Stay Indoors", "ควรอยู่ในอาคาร");

  const verdictPillClass =
    briefing?.verdict === "go"
      ? "pill pill-good"
      : briefing?.verdict === "caution"
        ? "pill pill-warn"
        : "pill pill-danger";

  return (
    <section className="da-card da-advice">
      {/* Signature HugCoeur Teal Gradient Header + Tha Phae Gate SVG */}
      <header>
        <h2>{t("For you today", "สำหรับคุณวันนี้")}</h2>
        <ThaPhaeGateArt />
      </header>

      <div className="da-advice-body">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
            marginBottom: 12,
          }}
        >
          <span className="da-overline">
            {t(
              "Gemini AI Daily Briefing · Personalized Action Plan",
              "สรุปคำแนะนำประจำวันโดย Gemini AI · เฉพาะบุคคล",
            )}
          </span>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!geminiConfigured || busyLang !== null}
              onClick={() => void handleGenerate(lang)}
            >
              <Sparkles size={14} />
              {busyLang === lang
                ? t("Generating...", "กำลังสร้าง...")
                : isThai
                  ? "สร้างสรุปภาษาไทย"
                  : "Generate Briefing (EN)"}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!geminiConfigured || busyLang !== null}
              onClick={() => void handleGenerate(isThai ? "en" : "th")}
            >
              <RefreshCw size={14} />
              {busyLang === (isThai ? "en" : "th")
                ? t("Generating...", "กำลังสร้าง...")
                : isThai
                  ? "Briefing (EN)"
                  : "สรุปภาษาไทย (TH)"}
            </button>
          </div>
        </div>

        {!geminiConfigured && (
          <div className="banner banner-info" style={{ marginBottom: 12 }}>
            <span>
              {t(
                "Set GEMINI_API_KEY in Convex environment variables to enable Gemini AI Daily Briefings.",
                "ตั้งค่า GEMINI_API_KEY ในตัวแปรสภาพแวดล้อม Convex เพื่อเปิดใช้งานสรุปคำแนะนำประจำวันจาก Gemini AI",
              )}
            </span>
          </div>
        )}

        {error && (
          <div className="banner banner-danger" style={{ marginBottom: 12 }}>
            <span>{error}</span>
          </div>
        )}

        {briefing ? (
          <div className="stack" style={{ gap: 14 }}>
            <div className="briefing-lead">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  flexWrap: "wrap",
                  marginBottom: 6,
                }}
              >
                <span className={verdictPillClass}>{verdictLabel}</span>
                <h3 style={{ margin: 0 }}>{briefing.headline}</h3>
              </div>
              <p style={{ margin: 0, color: "var(--muted)" }}>
                {briefing.summary}
              </p>

              <div className="da-listen">
                <button
                  type="button"
                  className="da-primary"
                  onClick={handleReadAloud}
                >
                  {speaking ? <VolumeX size={17} /> : <Volume2 size={17} />}
                  {speaking
                    ? t("Stop reading", "หยุดอ่าน")
                    : t("Read aloud", "ฟังคำแนะนำ")}
                </button>
              </div>
            </div>

            <div className="briefing-grid">
              <div className="briefing-tile">
                <div className="briefing-tile-head">
                  <Clock size={15} color="#0f766e" />
                  <span>{t("Best Window & Trend", "ช่วงเวลาที่เหมาะสม")}</span>
                </div>
                <p>{briefing.bestWindow}</p>
              </div>

              <div className="briefing-tile">
                <div className="briefing-tile-head">
                  <Shield size={15} color="#0f766e" />
                  <span>{t("Mask Guidance", "คำแนะนำหน้ากาก")}</span>
                </div>
                <p>{briefing.maskAdvice}</p>
              </div>

              <div className="briefing-tile">
                <div className="briefing-tile-head">
                  <Dumbbell size={15} color="#0f766e" />
                  <span>{t("Workout & Exertion", "การออกกำลังกาย")}</span>
                </div>
                <p>{briefing.workoutAdvice}</p>
              </div>

              <div className="briefing-tile">
                <div className="briefing-tile-head">
                  <Home size={15} color="#0f766e" />
                  <span>{t("Indoor & Filtration", "การดูแลในอาคาร")}</span>
                </div>
                <p>{briefing.indoorAdvice}</p>
              </div>
            </div>

            <div className="attribution-row" style={{ marginTop: 0 }}>
              <span>
                {t("Generated", "สร้างเมื่อ")} {formatTime(briefing.generatedAt)}{" "}
                · <code>{briefing.model}</code>
                {briefing.stationSnapshot
                  ? ` · ${briefing.stationSnapshot} (AQI ${briefing.aqiSnapshot ?? "—"})`
                  : ""}
              </span>
            </div>
          </div>
        ) : (
          <div className="empty-state">
            {t(
              "Click Generate Briefing to have Gemini synthesize your Garmin biometrics, health profile, and live AQICN forecast into a 4-part action plan.",
              "กดปุ่ม สร้างสรุปภาษาไทย หรือ Briefing (EN) เพื่อให้ Gemini วิเคราะห์ค่าสุขภาพ Garmin โปรไฟล์โรคประจำตัว และพยากรณ์ฝุ่น AQICN สด เป็นแผนดูแล 4 ด้านสำหรับคุณ",
            )}
          </div>
        )}
      </div>
    </section>
  );
}
