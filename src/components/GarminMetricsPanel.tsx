import {
  Activity,
  Droplets,
  Footprints,
  Gauge,
  HeartPulse,
  Moon,
  Wind,
} from "lucide-react";
import { useI18n } from "../lib/i18n";

interface DashboardLatest {
  daily: {
    calendarDate: string;
    restingHeartRateBpm?: number;
    minHeartRateBpm?: number;
    averageHeartRateBpm?: number;
    maxHeartRateBpm?: number;
    steps?: number;
    activeKilocalories?: number;
    averageStressLevel?: number;
    stressQualifier?: string;
  } | null;
  hrv: {
    calendarDate: string;
    lastNightAvgMs?: number;
    lastNight5MinHighMs?: number;
  } | null;
  stress: {
    calendarDate: string;
    averageStressLevel?: number;
    maxStressLevel?: number;
    bodyBatteryLatest?: number;
    bodyBatteryMax?: number;
  } | null;
  pulseOx: {
    calendarDate: string;
    averageSpo2?: number;
    minSpo2?: number;
    latestSpo2?: number;
  } | null;
  respiration: {
    calendarDate: string;
    averageBreathsPerMin?: number;
    minBreathsPerMin?: number;
    maxBreathsPerMin?: number;
  } | null;
  sleep: {
    calendarDate: string;
    durationInSeconds?: number;
    deepSleepSeconds?: number;
    lightSleepSeconds?: number;
    remSleepSeconds?: number;
    awakeSeconds?: number;
    sleepScore?: number;
    sleepQualifier?: string;
    averageSleepSpo2?: number;
    averageSleepRespiration?: number;
  } | null;
}

interface Props {
  connectionStatus?:
    | "connected"
    | "disconnected"
    | "deregistered"
    | "needs_reauth";
  latest: DashboardLatest;
  history: {
    hrvs: Array<{ calendarDate: string; lastNightAvgMs?: number }>;
    dailies: Array<{ calendarDate: string; restingHeartRateBpm?: number }>;
  };
  userContext: {
    restingHrBaselineBpm: number | null;
    hrv7DayAvgMs: number | null;
    hrvTrend: "improving" | "stable" | "declining" | "insufficient_data";
    hrvDeltaPct: number | null;
  };
}

function fmtNum(n?: number | null, fallback = "—"): string {
  return n !== undefined && n !== null ? String(n) : fallback;
}

function fmtHours(sec?: number, isThai = false): string {
  if (!sec) return "—";
  const hours = Math.floor(sec / 3600);
  const mins = Math.round((sec % 3600) / 60);
  return isThai ? `${hours} ชม. ${mins} น.` : `${hours}h ${mins}m`;
}

export function GarminMetricsPanel({
  connectionStatus,
  latest,
  history,
  userContext,
}: Props) {
  const { isThai, t } = useI18n();

  const hasAnyMetric = Boolean(
    latest.daily ||
      latest.hrv ||
      latest.pulseOx ||
      latest.respiration ||
      latest.stress ||
      latest.sleep,
  );

  if (!hasAnyMetric || connectionStatus !== "connected") {
    return (
      <section className="card">
        <div className="section-header" style={{ marginBottom: 10 }}>
          <div>
            <p className="section-kicker">
              {t("Reactive Biometrics", "ค่าชีวมิติเรียลไทม์")}
            </p>
            <h2 className="section-title">
              {t("Latest Garmin Health Metrics", "ค่าสุขภาพล่าสุดจาก Garmin")}
            </h2>
          </div>
        </div>
        <div className="empty-state">
          {connectionStatus === "deregistered" ||
          connectionStatus === "disconnected"
            ? t(
                "Garmin is disconnected. Reconnect your Garmin in the Garmin tab to resume live wellness syncing.",
                "ยกเลิกการเชื่อมต่อ Garmin แล้ว เชื่อมต่อใหม่ในแท็บ Garmin เพื่อซิงก์ข้อมูลสุขภาพสดอีกครั้ง",
              )
            : t(
                "No Garmin wellness summaries ingested yet. Connect your Garmin to stream daily summaries, HRV, SpO2, respiration, stress, and sleep in real time.",
                "ยังไม่มีข้อมูลสุขภาพจาก Garmin เชื่อมต่อบัญชี Garmin เพื่อรับค่า RHR, HRV, SpO2, การหายใจ, ความเครียด และการนอนแบบเรียลไทม์",
              )}
        </div>
      </section>
    );
  }

  const hrvBars = [...history.hrvs]
    .slice(0, 5)
    .reverse()
    .map((h) => ({
      date: h.calendarDate.slice(5),
      value: h.lastNightAvgMs ?? 0,
    }));
  const maxHrv = Math.max(80, ...hrvBars.map((b) => b.value));

  const sleep = latest.sleep;
  const totalStageSec =
    (sleep?.deepSleepSeconds ?? 0) +
    (sleep?.remSleepSeconds ?? 0) +
    (sleep?.lightSleepSeconds ?? 0) +
    (sleep?.awakeSeconds ?? 0);

  const hrvPillClass =
    userContext.hrvTrend === "declining"
      ? "pill pill-danger"
      : userContext.hrvTrend === "improving"
        ? "pill pill-good"
        : "pill";

  const hrvTrendLabel =
    userContext.hrvTrend === "insufficient_data"
      ? t("Collecting", "กำลังเก็บข้อมูล")
      : userContext.hrvTrend === "declining"
        ? t("Declining", "ลดลง")
        : userContext.hrvTrend === "improving"
          ? t("Improving", "ดีขึ้น")
          : t("Stable", "คงที่");

  const spo2Value =
    latest.pulseOx?.latestSpo2 ??
    latest.pulseOx?.averageSpo2 ??
    latest.sleep?.averageSleepSpo2;
  const spo2Low =
    (latest.pulseOx?.minSpo2 !== undefined && latest.pulseOx.minSpo2 < 94) ||
    (spo2Value !== undefined && spo2Value < 95);

  const stressVal =
    latest.stress?.averageStressLevel ?? latest.daily?.averageStressLevel;

  return (
    <section>
      <div className="section-header" style={{ marginBottom: 12 }}>
        <div>
          <p className="section-kicker">
            {t("Reactive Convex Query", "อัปเดตสดจาก Convex")}
          </p>
          <h2 className="section-title">
            {t("Latest Garmin Health Metrics", "ค่าสุขภาพล่าสุดจาก Garmin")}
          </h2>
        </div>
        <span className="pill">
          {t("Latest summary date:", "ข้อมูลล่าสุดวันที่:")}{" "}
          {latest.daily?.calendarDate ?? latest.hrv?.calendarDate ?? "—"}
        </span>
      </div>

      <div className="metrics-grid">
        {/* Heart Rate */}
        <article className="metric-card">
          <div className="metric-head">
            <span>{t("Resting Heart Rate", "ชีพจรขณะพัก (RHR)")}</span>
            <HeartPulse size={17} color="#0f766e" />
          </div>
          <div className="metric-value-row">
            <span className="metric-value">
              {fmtNum(latest.daily?.restingHeartRateBpm)}
            </span>
            <span className="metric-unit">bpm</span>
          </div>
          <div className="metric-sub">
            <span>
              {t("Baseline:", "ค่าฐาน:")}{" "}
              {fmtNum(userContext.restingHrBaselineBpm)} bpm
            </span>
            <span>
              {t("Range:", "ช่วง:")} {fmtNum(latest.daily?.minHeartRateBpm)}–
              {fmtNum(latest.daily?.maxHeartRateBpm)}
            </span>
          </div>
        </article>

        {/* HRV */}
        <article className="metric-card">
          <div className="metric-head">
            <span>{t("Overnight HRV (RMSSD)", "ค่า HRV ช่วงกลางคืน")}</span>
            <Activity size={17} color="#0f766e" />
          </div>
          <div
            className="metric-value-row"
            style={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <div>
              <span className="metric-value">
                {fmtNum(latest.hrv?.lastNightAvgMs)}
              </span>{" "}
              <span className="metric-unit">ms</span>
            </div>
            <span className={hrvPillClass}>
              {userContext.hrvDeltaPct !== null &&
              userContext.hrvTrend !== "insufficient_data"
                ? `${hrvTrendLabel} (${userContext.hrvDeltaPct > 0 ? "+" : ""}${userContext.hrvDeltaPct}%)`
                : hrvTrendLabel}
            </span>
          </div>
          {hrvBars.length > 0 && (
            <div
              className="spark-bars"
              aria-label={t("Recent HRV history", "ประวัติ HRV ล่าสุด")}
            >
              {hrvBars.map((bar, idx) => (
                <div className="spark-bar-col" key={`${bar.date}-${idx}`}>
                  <div
                    className={`spark-bar ${idx === hrvBars.length - 1 ? "spark-bar-latest" : ""}`}
                    style={{
                      height: `${Math.max(14, Math.round((bar.value / maxHrv) * 100))}%`,
                    }}
                    title={`${bar.date}: ${bar.value} ms`}
                  />
                  <span className="spark-label">{bar.date}</span>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* SpO2 */}
        <article className="metric-card">
          <div className="metric-head">
            <span>{t("SpO2 / Pulse Ox", "ออกซิเจนในเลือด (SpO2)")}</span>
            <Droplets size={17} color={spo2Low ? "#b91c1c" : "#0f766e"} />
          </div>
          <div
            className="metric-value-row"
            style={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <div>
              <span className="metric-value">{fmtNum(spo2Value)}</span>{" "}
              <span className="metric-unit">%</span>
            </div>
            {spo2Low ? (
              <span className="pill pill-danger">{t("Low dip", "ลดต่ำ")}</span>
            ) : (
              <span className="pill pill-good">{t("Normal", "ปกติ")}</span>
            )}
          </div>
          <div className="metric-sub">
            <span>
              {t("Avg:", "เฉลี่ย:")} {fmtNum(latest.pulseOx?.averageSpo2)}%
            </span>
            <span>
              {t("Min:", "ต่ำสุด:")} {fmtNum(latest.pulseOx?.minSpo2)}%
            </span>
          </div>
        </article>

        {/* Respiration */}
        <article className="metric-card">
          <div className="metric-head">
            <span>{t("Respiration Rate", "อัตราการหายใจ")}</span>
            <Wind size={17} color="#0f766e" />
          </div>
          <div className="metric-value-row">
            <span className="metric-value">
              {fmtNum(latest.respiration?.averageBreathsPerMin)}
            </span>
            <span className="metric-unit">brpm</span>
          </div>
          <div className="metric-sub">
            <span>
              {t("Sleep avg:", "ขณะหลับ:")}{" "}
              {fmtNum(latest.sleep?.averageSleepRespiration)} brpm
            </span>
            <span>
              {t("Range:", "ช่วง:")}{" "}
              {fmtNum(latest.respiration?.minBreathsPerMin)}–
              {fmtNum(latest.respiration?.maxBreathsPerMin)}
            </span>
          </div>
        </article>

        {/* Stress & Body Battery */}
        <article className="metric-card">
          <div className="metric-head">
            <span>{t("Stress & Body Battery", "ความเครียด & Body Battery")}</span>
            <Gauge size={17} color="#0f766e" />
          </div>
          <div
            className="metric-value-row"
            style={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <div>
              <span className="metric-value">{fmtNum(stressVal)}</span>{" "}
              <span className="metric-unit">/ 100</span>
            </div>
            {latest.daily?.stressQualifier && (
              <span
                className={`pill ${stressVal !== undefined && stressVal >= 45 ? "pill-warn" : "pill-good"}`}
              >
                {latest.daily.stressQualifier}
              </span>
            )}
          </div>
          <div className="metric-sub">
            <span>
              Body Battery: {fmtNum(latest.stress?.bodyBatteryLatest)} / 100
            </span>
            <span>
              {t("Max stress:", "สูงสุด:")}{" "}
              {fmtNum(latest.stress?.maxStressLevel)}
            </span>
          </div>
        </article>

        {/* Sleep & Daily Steps */}
        <article className="metric-card">
          <div className="metric-head">
            <span>{t("Sleep & Daily Activity", "การนอนหลับและก้าวเดิน")}</span>
            <Moon size={17} color="#0f766e" />
          </div>
          <div
            className="metric-value-row"
            style={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <div>
              <span className="metric-value">
                {fmtHours(sleep?.durationInSeconds, isThai)}
              </span>
            </div>
            {sleep?.sleepScore !== undefined && (
              <span
                className={`pill ${sleep.sleepScore < 65 ? "pill-warn" : "pill-good"}`}
              >
                {t("Score", "คะแนน")} {sleep.sleepScore}
              </span>
            )}
          </div>
          {totalStageSec > 0 && (
            <div
              className="sleep-stage-bar"
              title={t(
                "Sleep stages: Deep / REM / Light / Awake",
                "ระยะการนอน: หลับลึก / REM / หลับตื้น / ตื่น",
              )}
            >
              <div
                className="stage-deep"
                style={{
                  width: `${((sleep?.deepSleepSeconds ?? 0) / totalStageSec) * 100}%`,
                }}
              />
              <div
                className="stage-rem"
                style={{
                  width: `${((sleep?.remSleepSeconds ?? 0) / totalStageSec) * 100}%`,
                }}
              />
              <div
                className="stage-light"
                style={{
                  width: `${((sleep?.lightSleepSeconds ?? 0) / totalStageSec) * 100}%`,
                }}
              />
              <div
                className="stage-awake"
                style={{
                  width: `${((sleep?.awakeSeconds ?? 0) / totalStageSec) * 100}%`,
                }}
              />
            </div>
          )}
          <div className="metric-sub">
            <span
              style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
            >
              <Footprints size={13} />
              {latest.daily?.steps !== undefined
                ? `${latest.daily.steps.toLocaleString()} ${t("steps", "ก้าว")}`
                : `— ${t("steps", "ก้าว")}`}
            </span>
            <span>
              {fmtNum(latest.daily?.activeKilocalories)}{" "}
              {t("active kcal", "กิโลแคลอรี")}
            </span>
          </div>
        </article>
      </div>
    </section>
  );
}
