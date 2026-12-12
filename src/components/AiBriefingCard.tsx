import { useState } from "react";
import { useAction } from "convex/react";
import {
  Clock,
  Dumbbell,
  Home,
  RefreshCw,
  Shield,
  Sparkles,
} from "lucide-react";
import { api } from "../../convex/_generated/api";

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
  const generateDailyBriefing = useAction(api.aiAgent.generateDailyBriefing);
  const [busyLang, setBusyLang] = useState<"en" | "th" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (language: "en" | "th") => {
    setBusyLang(language);
    setError(null);
    try {
      await generateDailyBriefing({ userId, language });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate AI briefing.",
      );
    } finally {
      setBusyLang(null);
    }
  };

  const verdictLabel =
    briefing?.verdict === "go"
      ? "Clear to Go"
      : briefing?.verdict === "caution"
        ? "Moderate Caution"
        : "Stay Indoors";

  const verdictPillClass =
    briefing?.verdict === "go"
      ? "pill pill-good"
      : briefing?.verdict === "caution"
        ? "pill pill-warn"
        : "pill pill-danger";

  return (
    <section className="card">
      <div className="section-header" style={{ marginBottom: 14 }}>
        <div>
          <p className="section-kicker">Gemini AI Daily Briefing</p>
          <h2 className="section-title">Personalized Action Plan</h2>
        </div>

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!geminiConfigured || busyLang !== null}
            onClick={() => void handleGenerate("en")}
          >
            <Sparkles size={14} />
            {busyLang === "en" ? "Generating..." : "Briefing (EN)"}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!geminiConfigured || busyLang !== null}
            onClick={() => void handleGenerate("th")}
          >
            <RefreshCw size={14} />
            {busyLang === "th" ? "กำลังสร้าง..." : "สรุปภาษาไทย (TH)"}
          </button>
        </div>
      </div>

      {!geminiConfigured && (
        <div className="banner banner-info" style={{ marginBottom: 12 }}>
          <span>
            Set <code>GEMINI_API_KEY</code> in Convex environment variables to
            enable Gemini AI Daily Briefings.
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
              <strong style={{ fontSize: 16 }}>{briefing.headline}</strong>
            </div>
            <p style={{ margin: 0, fontSize: 14, color: "var(--text-muted)" }}>
              {briefing.summary}
            </p>
          </div>

          <div className="briefing-grid">
            <div className="briefing-tile">
              <div className="briefing-tile-head">
                <Clock size={15} color="#0f766e" />
                <span>Best Window &amp; Trend</span>
              </div>
              <p>{briefing.bestWindow}</p>
            </div>

            <div className="briefing-tile">
              <div className="briefing-tile-head">
                <Shield size={15} color="#0f766e" />
                <span>Mask Guidance</span>
              </div>
              <p>{briefing.maskAdvice}</p>
            </div>

            <div className="briefing-tile">
              <div className="briefing-tile-head">
                <Dumbbell size={15} color="#0f766e" />
                <span>Workout &amp; Exertion</span>
              </div>
              <p>{briefing.workoutAdvice}</p>
            </div>

            <div className="briefing-tile">
              <div className="briefing-tile-head">
                <Home size={15} color="#0f766e" />
                <span>Indoor &amp; Filtration</span>
              </div>
              <p>{briefing.indoorAdvice}</p>
            </div>
          </div>

          <div className="attribution-row" style={{ marginTop: 0 }}>
            <span>
              Generated{" "}
              {new Date(briefing.generatedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              using <code>{briefing.model}</code>
              {briefing.stationSnapshot
                ? ` · Snapshot: ${briefing.stationSnapshot} (AQI ${briefing.aqiSnapshot ?? "—"}) · Sensitivity: ${briefing.sensitivitySnapshot}`
                : ""}
            </span>
          </div>
        </div>
      ) : (
        <div className="empty-state">
          Click <strong>Briefing (EN)</strong> or{" "}
          <strong>สรุปภาษาไทย (TH)</strong> to have Gemini synthesize your
          Garmin biometrics, health profile, and live AQICN forecast into a
          4-part action plan.
        </div>
      )}
    </section>
  );
}
