import { useEffect, useRef, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  MapPin,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { api } from "../../convex/_generated/api";

interface Props {
  userId: string;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ConvexError) {
    return typeof err.data === "string" ? err.data : JSON.stringify(err.data);
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function UserContextAndAqiPanel({ userId }: Props) {
  const userContext = useQuery(api.garminData.getUserContext, { userId });
  const aqiData = useQuery(api.airQuality.getPersonalizedAdvisory, { userId });
  const refreshAirQuality = useAction(api.airQuality.refreshAirQuality);

  const [locationInput, setLocationInput] = useState("chiang-mai");
  const [loadingAqi, setLoadingAqi] = useState(false);
  const [aqiError, setAqiError] = useState<string | null>(null);
  const autoFetchedRef = useRef(false);

  // Auto-fetch live station data once when AQICN_TOKEN is configured and no reading exists yet
  useEffect(() => {
    if (
      aqiData !== undefined &&
      aqiData.aqicnConfigured &&
      aqiData.reading === null &&
      !autoFetchedRef.current
    ) {
      autoFetchedRef.current = true;
      setLoadingAqi(true);
      refreshAirQuality({ userId, location: "chiang-mai" })
        .catch((err) => {
          setAqiError(extractErrorMessage(err, "Failed to fetch AQICN feed."));
        })
        .finally(() => setLoadingAqi(false));
    }
  }, [aqiData, refreshAirQuality, userId]);

  const handleFetchCity = async (city: string) => {
    setLocationInput(city);
    setLoadingAqi(true);
    setAqiError(null);
    try {
      await refreshAirQuality({ userId, location: city });
    } catch (err) {
      setAqiError(extractErrorMessage(err, "Failed to fetch AQICN feed."));
    } finally {
      setLoadingAqi(false);
    }
  };

  const handleUseGeolocation = () => {
    if (!navigator.geolocation) {
      setAqiError("Browser geolocation is not available.");
      return;
    }
    setLoadingAqi(true);
    setAqiError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await refreshAirQuality({
            userId,
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
        } catch (err) {
          setAqiError(extractErrorMessage(err, "Failed to fetch geo AQI."));
        } finally {
          setLoadingAqi(false);
        }
      },
      () => {
        setLoadingAqi(false);
        setAqiError("Location permission denied; enter a city slug instead.");
      },
    );
  };

  const sensitivityClass =
    userContext?.cardiopulmonarySensitivity === "high"
      ? "pill pill-danger"
      : userContext?.cardiopulmonarySensitivity === "elevated"
        ? "pill pill-warn"
        : "pill pill-good";

  const reading = aqiData?.reading;
  const advisory = aqiData?.advisory;
  const aqicnConfigured = aqiData?.aqicnConfigured ?? false;

  return (
    <section className="two-col">
      {/* Garmin User Context Summary */}
      <article className="card">
        <div className="section-header" style={{ marginBottom: 12 }}>
          <div>
            <p className="section-kicker">Air-Quality Personalization Context</p>
            <h2 className="section-title">Garmin User Context Query</h2>
          </div>
          {userContext && (
            <span className={sensitivityClass}>
              Sensitivity: {userContext.cardiopulmonarySensitivity}
            </span>
          )}
        </div>

        {userContext ? (
          <>
            <p
              style={{
                margin: "0 0 12px",
                fontSize: 14,
                color: "var(--text)",
                fontWeight: 500,
              }}
            >
              {userContext.summaryText}
            </p>

            <div className="chip-grid" style={{ marginBottom: 12 }}>
              <span className="chip">
                Alert threshold:{" "}
                <strong>AQI &gt; {userContext.recommendedAqiAlertThreshold}</strong>
              </span>
              <span className="chip">
                RHR: <strong>{userContext.restingHrBpm ?? "—"} bpm</strong>
              </span>
              <span className="chip">
                HRV:{" "}
                <strong>
                  {userContext.hrvLastNightMs ?? "—"} ms ({userContext.hrvTrend})
                </strong>
              </span>
              <span className="chip">
                SpO2: <strong>{userContext.spo2AvgPct ?? "—"}%</strong>
              </span>
              <span className="chip">
                Resp: <strong>{userContext.respirationAvgBpm ?? "—"} brpm</strong>
              </span>
              <span className="chip">
                Stress: <strong>{userContext.stressAvg ?? "—"}/100</strong>
              </span>
            </div>

            {userContext.sensitivityReasons.length > 0 && (
              <div>
                <div className="meta-label">Physiological signals</div>
                <ul className="reason-list">
                  {userContext.sensitivityReasons.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              </div>
            )}

            <details style={{ marginTop: 14 }}>
              <summary>Inspect raw api.garminData.getUserContext payload</summary>
              <pre className="code-block">
                {JSON.stringify(userContext, null, 2)}
              </pre>
            </details>
          </>
        ) : (
          <div className="empty-state">Loading user context...</div>
        )}
      </article>

      {/* Live AQICN Integration */}
      <article className="card">
        <div className="section-header" style={{ marginBottom: 12 }}>
          <div>
            <p className="section-kicker">Live Air Quality · aqicn.org/api</p>
            <h2 className="section-title">Personalized AQI Advisory</h2>
          </div>
          <span
            className={`pill ${aqicnConfigured ? "pill-good" : "pill-warn"}`}
          >
            {aqicnConfigured ? "AQICN Live" : "AQICN_TOKEN Required"}
          </span>
        </div>

        <form
          className="input-group"
          style={{ marginBottom: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            void handleFetchCity(locationInput);
          }}
        >
          <input
            type="text"
            className="text-input"
            value={locationInput}
            onChange={(e) => setLocationInput(e.target.value)}
            placeholder="City slug (e.g. chiang-mai, bangkok)"
            aria-label="AQICN city"
            disabled={!aqicnConfigured}
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={loadingAqi || !aqicnConfigured}
          >
            <RefreshCw size={14} />
            {loadingAqi ? "Fetching..." : "Refresh AQI"}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleUseGeolocation}
            disabled={loadingAqi || !aqicnConfigured}
            title="Use browser GPS coordinates"
          >
            <Compass size={14} />
            GPS
          </button>
        </form>

        {aqiData !== undefined && !aqicnConfigured && (
          <div className="banner banner-warn" style={{ marginBottom: 12 }}>
            <div>
              <strong>Real AQICN token required:</strong> get a free API token
              at{" "}
              <a
                href="https://aqicn.org/data-platform/token/"
                target="_blank"
                rel="noreferrer"
              >
                aqicn.org/data-platform/token
              </a>{" "}
              and configure it with{" "}
              <code>npx convex env set AQICN_TOKEN &apos;&lt;token&gt;&apos;</code>
              .
            </div>
          </div>
        )}

        {aqiError && (
          <div className="banner banner-danger" style={{ marginBottom: 12 }}>
            <span>{aqiError}</span>
          </div>
        )}

        {reading && advisory ? (
          <div className="stack" style={{ gap: 12 }}>
            <div className="aqi-hero">
              <div className={`aqi-badge aqi-${advisory.aqiSeverity}`}>
                {reading.aqi}
                <div style={{ fontSize: 10, fontWeight: 700, marginTop: 3 }}>
                  US AQI
                </div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 15,
                    display: "flex",
                    alignItems: "center",
                    gap: 5,
                  }}
                >
                  <MapPin size={15} color="#0f766e" />
                  {reading.stationName}
                </div>
                <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                  {advisory.aqiLevel}
                  {reading.dominantPollutant
                    ? ` · Dominant: ${reading.dominantPollutant.toUpperCase()}`
                    : ""}
                </div>
                {reading.measuredAt && (
                  <div style={{ fontSize: 11.5, color: "var(--text-soft)" }}>
                    Station time: {reading.measuredAt}
                  </div>
                )}
              </div>
            </div>

            <div className="chip-grid">
              {reading.pm25 !== undefined && (
                <span className="chip">
                  PM2.5: <strong>{reading.pm25}</strong>
                </span>
              )}
              {reading.pm10 !== undefined && (
                <span className="chip">
                  PM10: <strong>{reading.pm10}</strong>
                </span>
              )}
              {reading.o3 !== undefined && (
                <span className="chip">
                  O3: <strong>{reading.o3}</strong>
                </span>
              )}
              {reading.no2 !== undefined && (
                <span className="chip">
                  NO2: <strong>{reading.no2}</strong>
                </span>
              )}
              {reading.temperatureC !== undefined && (
                <span className="chip">
                  Temp: <strong>{reading.temperatureC}°C</strong>
                </span>
              )}
              {reading.humidityPct !== undefined && (
                <span className="chip">
                  Humidity: <strong>{reading.humidityPct}%</strong>
                </span>
              )}
            </div>

            <div
              className={`banner ${
                advisory.alertLevel === "warning"
                  ? "banner-danger"
                  : advisory.alertLevel === "caution"
                    ? "banner-warn"
                    : "banner-good"
              }`}
              style={{ flexDirection: "column", gap: 6 }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontWeight: 700,
                }}
              >
                {advisory.alertLevel === "warning" ? (
                  <ShieldAlert size={17} />
                ) : advisory.alertLevel === "caution" ? (
                  <AlertTriangle size={17} />
                ) : (
                  <CheckCircle2 size={17} />
                )}
                {advisory.headline}
              </div>
              <ul
                className="reason-list"
                style={{ marginTop: 2, color: "inherit" }}
              >
                {advisory.guidance.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
            </div>

            {reading.attributions.length > 0 && (
              <div className="attribution-row">
                <span>Data sources:</span>
                {reading.attributions.map((attr, idx) => (
                  <span key={idx}>
                    <a href={attr.url} target="_blank" rel="noreferrer">
                      {attr.name}
                    </a>
                    {idx < reading.attributions.length - 1 ? " · " : ""}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="empty-state">
            {!aqicnConfigured
              ? "Configure AQICN_TOKEN in Convex to pull live air-quality station readings."
              : loadingAqi
                ? "Fetching live air quality from aqicn.org/api..."
                : "Click Refresh AQI to pull live station data from aqicn.org/api."}
          </div>
        )}
      </article>
    </section>
  );
}
