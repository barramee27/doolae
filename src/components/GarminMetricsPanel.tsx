import {
  Activity,
  Droplets,
  Footprints,
  Gauge,
  HeartPulse,
  Moon,
  Wind,
} from "lucide-react";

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
  connectionStatus?: "connected" | "disconnected" | "deregistered" | "needs_reauth";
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

function fmtHours(sec?: number): string {
  if (!sec) return "—";
  const hours = Math.floor(sec / 3600);
  const mins = Math.round((sec % 3600) / 60);
  return `${hours}h ${mins}m`;
}

export function GarminMetricsPanel({
  connectionStatus,
  latest,
  history,
  userContext,
}: Props) {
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
            <p className="section-kicker">Reactive Biometrics</p>
            <h2 className="section-title">Latest Garmin Health Metrics</h2>
          </div>
        </div>
        <div className="empty-state">
          {connectionStatus === "deregistered" ||
          connectionStatus === "disconnected"
            ? "Garmin is disconnected. Reconnect your Garmin above to resume live wellness syncing."
            : "No Garmin wellness summaries ingested yet. Connect your Garmin above to stream daily summaries, HRV, SpO2, respiration, stress, and sleep in real time."}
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
          <p className="section-kicker">Reactive Convex Query</p>
          <h2 className="section-title">Latest Garmin Health Metrics</h2>
        </div>
        <span className="pill">
          Latest summary date:{" "}
          {latest.daily?.calendarDate ?? latest.hrv?.calendarDate ?? "—"}
        </span>
      </div>

      <div className="metrics-grid">
        {/* Heart Rate */}
        <article className="metric-card">
          <div className="metric-head">
            <span>Resting Heart Rate</span>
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
              Baseline: {fmtNum(userContext.restingHrBaselineBpm)} bpm
            </span>
            <span>
              Range: {fmtNum(latest.daily?.minHeartRateBpm)}–
              {fmtNum(latest.daily?.maxHeartRateBpm)}
            </span>
          </div>
        </article>

        {/* HRV */}
        <article className="metric-card">
          <div className="metric-head">
            <span>Overnight HRV (RMSSD)</span>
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
              {userContext.hrvTrend === "insufficient_data"
                ? "Collecting"
                : userContext.hrvDeltaPct !== null
                  ? `${userContext.hrvTrend} (${userContext.hrvDeltaPct > 0 ? "+" : ""}${userContext.hrvDeltaPct}%)`
                  : userContext.hrvTrend}
            </span>
          </div>
          {hrvBars.length > 0 && (
            <div className="spark-bars" aria-label="Recent HRV history">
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
            <span>SpO2 / Pulse Ox</span>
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
              <span className="pill pill-danger">Low dip</span>
            ) : (
              <span className="pill pill-good">Normal</span>
            )}
          </div>
          <div className="metric-sub">
            <span>Avg: {fmtNum(latest.pulseOx?.averageSpo2)}%</span>
            <span>Min: {fmtNum(latest.pulseOx?.minSpo2)}%</span>
          </div>
        </article>

        {/* Respiration */}
        <article className="metric-card">
          <div className="metric-head">
            <span>Respiration Rate</span>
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
              Sleep avg: {fmtNum(latest.sleep?.averageSleepRespiration)} brpm
            </span>
            <span>
              Range: {fmtNum(latest.respiration?.minBreathsPerMin)}–
              {fmtNum(latest.respiration?.maxBreathsPerMin)}
            </span>
          </div>
        </article>

        {/* Stress & Body Battery */}
        <article className="metric-card">
          <div className="metric-head">
            <span>Stress & Body Battery</span>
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
            <span>Max stress: {fmtNum(latest.stress?.maxStressLevel)}</span>
          </div>
        </article>

        {/* Sleep & Daily Steps */}
        <article className="metric-card">
          <div className="metric-head">
            <span>Sleep & Daily Activity</span>
            <Moon size={17} color="#0f766e" />
          </div>
          <div
            className="metric-value-row"
            style={{ justifyContent: "space-between", alignItems: "center" }}
          >
            <div>
              <span className="metric-value">
                {fmtHours(sleep?.durationInSeconds)}
              </span>
            </div>
            {sleep?.sleepScore !== undefined && (
              <span
                className={`pill ${sleep.sleepScore < 65 ? "pill-warn" : "pill-good"}`}
              >
                Score {sleep.sleepScore}
              </span>
            )}
          </div>
          {totalStageSec > 0 && (
            <div
              className="sleep-stage-bar"
              title="Sleep stages: Deep / REM / Light / Awake"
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
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <Footprints size={13} />
              {latest.daily?.steps !== undefined
                ? `${latest.daily.steps.toLocaleString()} steps`
                : "— steps"}
            </span>
            <span>{fmtNum(latest.daily?.activeKilocalories)} active kcal</span>
          </div>
        </article>
      </div>
    </section>
  );
}
