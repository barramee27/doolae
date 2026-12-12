import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Glasses,
  MapPin,
  ShieldAlert,
  Sparkles,
  Watch,
} from "lucide-react";

interface Props {
  aqiData:
    | {
        aqicnConfigured?: boolean;
        reading: {
          aqi: number;
          pm25?: number;
          stationName: string;
          dominantPollutant?: string;
          temperatureC?: number;
          humidityPct?: number;
        } | null;
        advisory: {
          aqiLevel: string;
          aqiSeverity: string;
          alertLevel: "clear" | "caution" | "warning";
          personalThreshold: number;
          exceedsPersonalThreshold: boolean;
          headline: string;
          guidance: string[];
          sensitivity: "standard" | "elevated" | "high";
          reasons: string[];
        } | null;
        exposure: {
          outdoorPm25UgM3: number;
          effectiveDailyAvgUgM3: number;
          whoMultiple: number;
          exposureReductionPct: number;
        } | null;
        userContext: {
          connected: boolean;
          cardiopulmonarySensitivity: "standard" | "elevated" | "high";
          recommendedAqiAlertThreshold: number;
          hrvLastNightMs: number | null;
          spo2AvgPct: number | null;
          bodyBatteryLatest: number | null;
        };
      }
    | undefined;
  onOpenCoach: () => void;
  onOpenGarmin: () => void;
  onOpenVrWalk?: () => void;
}

export function HeroStatusBanner({
  aqiData,
  onOpenCoach,
  onOpenGarmin,
  onOpenVrWalk,
}: Props) {
  const reading = aqiData?.reading;
  const advisory = aqiData?.advisory;
  const exposure = aqiData?.exposure;
  const userContext = aqiData?.userContext;
  const isLoading = aqiData === undefined;
  const isUnconfigured = aqiData !== undefined && aqiData.aqicnConfigured === false;

  const tone: "danger" | "warn" | "good" | "info" = !advisory
    ? "info"
    : advisory.alertLevel === "warning"
      ? "danger"
      : advisory.alertLevel === "caution"
        ? "warn"
        : "good";

  const statusLabel =
    tone === "danger"
      ? "Protect Airways"
      : tone === "warn"
        ? "Moderate Caution"
        : tone === "good"
          ? "Good to Go"
          : isLoading
            ? "Loading AQI"
            : isUnconfigured
              ? "AQI Unconfigured"
              : "No AQI Data";

  return (
    <section className={`hero-card hero-${tone}`}>
      <div className="hero-main">
        <div className="hero-left">
          <div className="hero-kicker-row">
            <span className={`pill pill-${tone}`}>
              {tone === "danger" ? (
                <ShieldAlert size={13} />
              ) : tone === "warn" ? (
                <AlertTriangle size={13} />
              ) : tone === "good" ? (
                <CheckCircle2 size={13} />
              ) : (
                <Clock size={13} />
              )}
              {statusLabel}
            </span>
            {reading && (
              <span className="pill">
                <MapPin size={12} />
                {reading.stationName}
              </span>
            )}
            {userContext && (
              <span
                className={`pill ${
                  userContext.cardiopulmonarySensitivity === "high"
                    ? "pill-danger"
                    : userContext.cardiopulmonarySensitivity === "elevated"
                      ? "pill-warn"
                      : "pill-good"
                }`}
              >
                <Activity size={12} />
                Sensitivity: {userContext.cardiopulmonarySensitivity} (Limit AQI{" "}
                {userContext.recommendedAqiAlertThreshold})
              </span>
            )}
          </div>

          <h2 className="hero-headline">
            {advisory
              ? advisory.headline
              : isLoading
                ? "Loading your live Chiang Mai air quality & Garmin readiness..."
                : isUnconfigured
                  ? "Live air-quality data is not configured yet"
                  : "Live air-quality data is not available yet"}
          </h2>

          <p className="hero-sub">
            {advisory?.guidance[0] ??
              (isLoading
                ? "Connecting live AQICN stations with your wearable recovery baseline."
                : isUnconfigured
                  ? "Configure AQICN_TOKEN in Convex environment variables to load live AQI safety guidance."
                  : "Load a station below or use GPS to check live air quality before heading outdoors.")}
          </p>

          <div className="btn-row" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={onOpenCoach}
            >
              <Bot size={15} />
              Ask doolae AI Coach
            </button>
            {onOpenVrWalk && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenVrWalk}
              >
                <Glasses size={15} />
                {advisory?.exceedsPersonalThreshold
                  ? "Take Smoke-Free VR Walk"
                  : "Chiang Mai VR Walk"}
              </button>
            )}
            {userContext && !userContext.connected && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onOpenGarmin}
              >
                <Watch size={15} />
                Connect Garmin for Biometrics
              </button>
            )}
          </div>
        </div>

        <div className="hero-right">
          <div
            className={`hero-aqi-orb aqi-${advisory?.aqiSeverity ?? "unknown"}`}
          >
            <div className="hero-aqi-num">{reading ? reading.aqi : "—"}</div>
            <div className="hero-aqi-label">US AQI</div>
            <div className="hero-aqi-level">
              {advisory?.aqiLevel ?? (isLoading ? "Fetching" : "Unavailable")}
            </div>
          </div>

          <div className="hero-mini-stats">
            <div className="hero-stat-box">
              <span className="meta-label">Your Limit</span>
              <span className="hero-stat-val">
                AQI {userContext?.recommendedAqiAlertThreshold ?? 100}
              </span>
            </div>
            <div className="hero-stat-box">
              <span className="meta-label">Outdoor PM2.5</span>
              <span className="hero-stat-val">
                {exposure ? `${exposure.outdoorPm25UgM3} µg/m³` : "—"}
              </span>
            </div>
            <div className="hero-stat-box">
              <span className="meta-label">WHO Ratio</span>
              <span className="hero-stat-val">
                {exposure ? `${exposure.whoMultiple}×` : "—"}
              </span>
            </div>
            <div className="hero-stat-box">
              <span className="meta-label">HRV / SpO2</span>
              <span className="hero-stat-val">
                {userContext?.connected
                  ? `${userContext.hrvLastNightMs ?? "—"}ms · ${userContext.spo2AvgPct ?? "—"}%`
                  : "Not linked"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {advisory && advisory.reasons.length > 0 && (
        <div className="hero-footer">
          <Sparkles size={14} color="#0f766e" style={{ flexShrink: 0 }} />
          <span>
            <strong>Why this threshold:</strong> {advisory.reasons.join(" · ")}
          </span>
        </div>
      )}
    </section>
  );
}
