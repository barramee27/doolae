import { useEffect, useRef, useState } from "react";
import { useAction, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  MapPin,
  RefreshCw,
  Search,
  ShieldAlert,
  Wind,
} from "lucide-react";
import { api } from "../../convex/_generated/api";
import {
  translateAqiLevel,
  translateGarminContextSummary,
  translateGarminReason,
  translateSensitivity,
  useI18n,
} from "../lib/i18n";

interface Props {
  userId: string;
  showRawContext?: boolean;
}

const STATION_PRESETS = [
  { labelEn: "Chiang Mai", labelTh: "เชียงใหม่", slug: "chiang-mai" },
  { labelEn: "City Hall CM", labelTh: "ศูนย์ราชการ ชม.", slug: "@6817" },
  { labelEn: "Yupparaj CM", labelTh: "ร.ร.ยุพราชฯ", slug: "@1822" },
  { labelEn: "Chiang Rai", labelTh: "เชียงราย", slug: "chiang-rai" },
  { labelEn: "Bangkok", labelTh: "กรุงเทพฯ", slug: "bangkok" },
  { labelEn: "Phuket", labelTh: "ภูเก็ต", slug: "phuket" },
];

function aqiBarColor(aqi: number): string {
  if (aqi <= 25) return "#58b0d5";
  if (aqi <= 50) return "#39a775";
  if (aqi <= 100) return "#dfb027";
  if (aqi <= 150) return "#e9893e";
  return "#d55d5f";
}

interface StationSearchResult {
  uid: number;
  aqi: number | null;
  stationName: string;
  stationSlug: string;
  country?: string;
  measuredAt?: string;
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

export function UserContextAndAqiPanel({
  userId,
  showRawContext = false,
}: Props) {
  const { isThai, t } = useI18n();
  const userContext = useQuery(api.garminData.getUserContext, { userId });
  const aqiData = useQuery(api.airQuality.getPersonalizedAdvisory, { userId });
  const refreshAirQuality = useAction(api.airQuality.refreshAirQuality);
  const searchStations = useAction(api.airQuality.searchStations);

  const [locationInput, setLocationInput] = useState("chiang-mai");
  const [loadingAqi, setLoadingAqi] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<
    StationSearchResult[] | null
  >(null);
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
    setSearchResults(null);
    try {
      await refreshAirQuality({ userId, location: city });
    } catch (err) {
      setAqiError(
        extractErrorMessage(
          err,
          t("Failed to fetch AQICN feed.", "ดึงข้อมูลจาก AQICN ไม่สำเร็จ"),
        ),
      );
    } finally {
      setLoadingAqi(false);
    }
  };

  const handleSearchStations = async () => {
    const q = locationInput.trim() || "chiang mai";
    setSearching(true);
    setAqiError(null);
    try {
      const res = await searchStations({ keyword: q });
      setSearchResults(res.stations);
    } catch (err) {
      setAqiError(
        err instanceof Error
          ? err.message
          : t("Station search failed.", "ค้นหาสถานีไม่สำเร็จ"),
      );
    } finally {
      setSearching(false);
    }
  };

  const handleUseGeolocation = () => {
    if (!navigator.geolocation) {
      setAqiError(
        t(
          "Browser geolocation is not available.",
          "เบราว์เซอร์ไม่รองรับการระบุตำแหน่ง GPS",
        ),
      );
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
          setAqiError(
            extractErrorMessage(
              err,
              t("Failed to fetch geo AQI.", "ดึงค่าฝุ่นจากพิกัด GPS ไม่สำเร็จ"),
            ),
          );
        } finally {
          setLoadingAqi(false);
        }
      },
      () => {
        setLoadingAqi(false);
        setAqiError(
          t(
            "Location permission denied; enter a city slug instead.",
            "ไม่ได้รับสิทธิ์เข้าถึงตำแหน่ง กรุณาพิมพ์ชื่อเมืองหรือรหัสสถานีแทน",
          ),
        );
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
  const forecast = reading?.forecastPm25 ?? [];
  const maxForecast = Math.max(100, ...forecast.map((d) => d.max));

  return (
    <section className="two-col">
      {/* Live AQICN Integration */}
      <article className="card">
        <div className="section-header" style={{ marginBottom: 12 }}>
          <div>
            <p className="section-kicker">
              {t("Live Air Quality · aqicn.org/api", "คุณภาพอากาศสด · aqicn.org/api")}
            </p>
            <h2 className="section-title">
              {t("Chiang Mai & Global AQI Monitor", "สถานีตรวจวัดเชียงใหม่และทั่วไทย")}
            </h2>
          </div>
          <span
            className={`pill ${aqicnConfigured ? "pill-good" : "pill-warn"}`}
          >
            {aqicnConfigured
              ? t("AQICN Live", "AQICN สด")
              : t("AQICN_TOKEN Required", "ต้องตั้งค่า AQICN_TOKEN")}
          </span>
        </div>

        {/* Chiang Mai & Thailand Presets */}
        <div className="preset-row">
          {STATION_PRESETS.map((preset) => (
            <button
              key={preset.slug}
              type="button"
              className={`preset-pill ${reading?.requestedLocation === preset.slug ? "preset-pill-active" : ""}`}
              disabled={loadingAqi}
              onClick={() => void handleFetchCity(preset.slug)}
            >
              {isThai ? preset.labelTh : preset.labelEn}
            </button>
          ))}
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
            placeholder={t(
              "City or station (e.g. chiang-mai, bangkok, @6817)",
              "ชื่อเมืองหรือสถานี (เช่น chiang-mai, bangkok, @6817)",
            )}
            aria-label={t("AQICN city or station", "เมืองหรือสถานี AQICN")}
            disabled={!aqicnConfigured}
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={loadingAqi || !aqicnConfigured}
          >
            <RefreshCw size={14} className={loadingAqi ? "spin" : ""} />
            {loadingAqi ? t("Fetching...", "กำลังโหลด...") : t("Load", "ดึงข้อมูล")}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleSearchStations()}
            disabled={searching || loadingAqi}
            title={t("Search nearby AQICN stations", "ค้นหาสถานี AQICN ใกล้เคียง")}
          >
            <Search size={14} />
            {searching ? "..." : t("Find Stations", "ค้นหาสถานี")}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleUseGeolocation}
            disabled={loadingAqi || !aqicnConfigured}
            title={t("Use browser GPS coordinates", "ใช้พิกัด GPS ปัจจุบัน")}
          >
            <Compass size={14} />
            GPS
          </button>
        </form>

        {/* Station Search Results */}
        {searchResults && (
          <div className="station-results">
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 6,
              }}
            >
              <span className="meta-label">
                {t("Matching Live Stations", "สถานีสดที่พบ")} ({searchResults.length})
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: "4px 10px", fontSize: 12, minHeight: 34 }}
                onClick={() => setSearchResults(null)}
              >
                {t("Close", "ปิด")}
              </button>
            </div>
            {searchResults.length === 0 ? (
              <div className="sidebar-sub">
                {t("No matching stations found.", "ไม่พบสถานีที่ตรงกัน")}
              </div>
            ) : (
              <div className="station-list">
                {searchResults.slice(0, 6).map((st) => (
                  <button
                    key={st.uid}
                    type="button"
                    className="station-row"
                    onClick={() => void handleFetchCity(`@${st.uid}`)}
                  >
                    <span className="station-name">{st.stationName}</span>
                    <span
                      className="pill"
                      style={{
                        background:
                          st.aqi !== null ? aqiBarColor(st.aqi) : "#94a3b8",
                        color: "#fff",
                        borderColor: "transparent",
                        padding: "3px 9px",
                        fontSize: 11.5,
                      }}
                    >
                      {st.aqi !== null
                        ? `AQI ${st.aqi}`
                        : t("Offline", "ออฟไลน์")}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {aqiData !== undefined && !aqicnConfigured && (
          <div className="banner banner-warn" style={{ marginBottom: 12 }}>
            <div>
              <strong>
                {t("Real AQICN token required:", "ต้องตั้งค่า AQICN Token:")}
              </strong>{" "}
              {t("Get a free API token at", "รับโทเคนฟรีได้ที่")}{" "}
              <a
                href="https://aqicn.org/data-platform/token/"
                target="_blank"
                rel="noreferrer"
              >
                aqicn.org/data-platform/token
              </a>{" "}
              {t("and set it via", "แล้วตั้งค่าด้วย")}{" "}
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
                  <MapPin size={15} color="#0f766e" style={{ flexShrink: 0 }} />
                  <span>{reading.stationName}</span>
                </div>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  {translateAqiLevel(advisory.aqiLevel, isThai)}
                  {reading.dominantPollutant
                    ? ` · ${t("Dominant", "สารหลัก")}: ${reading.dominantPollutant.toUpperCase()}`
                    : ""}
                </div>
                {reading.measuredAt && (
                  <div style={{ fontSize: 11.5, color: "var(--muted)" }}>
                    {t("Station time:", "เวลาสถานี:")} {reading.measuredAt}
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
                  {t("Temp", "อุณหภูมิ")}: <strong>{reading.temperatureC}°C</strong>
                </span>
              )}
              {reading.humidityPct !== undefined && (
                <span className="chip">
                  {t("Humidity", "ความชื้น")}: <strong>{reading.humidityPct}%</strong>
                </span>
              )}
              {reading.windMs !== undefined && (
                <span className="chip">
                  <Wind
                    size={11}
                    style={{ verticalAlign: "-1px", marginRight: 3 }}
                  />
                  {t("Wind", "ลม")}: <strong>{reading.windMs} m/s</strong>
                </span>
              )}
            </div>

            {/* Multi-Day PM2.5 Forecast Chart */}
            {forecast.length > 0 && (
              <div className="forecast-box">
                <div className="meta-label" style={{ marginBottom: 8 }}>
                  {t(
                    "Multi-Day PM2.5 Forecast (Daily Avg & Peak AQI)",
                    "พยากรณ์ค่า PM2.5 ล่วงหน้า (เฉลี่ยและสูงสุดต่อวัน)",
                  )}
                </div>
                <div className="forecast-bars">
                  {forecast.map((day) => {
                    const avgHeight = Math.max(
                      16,
                      Math.round((day.avg / maxForecast) * 100),
                    );
                    const maxHeight = Math.max(
                      avgHeight,
                      Math.round((day.max / maxForecast) * 100),
                    );
                    return (
                      <div
                        key={day.day}
                        className="forecast-col"
                        title={`${day.day}: min ${day.min}, avg ${day.avg}, max ${day.max} AQI`}
                      >
                        <span className="forecast-val">{day.avg}</span>
                        <div className="forecast-track">
                          <div
                            className="forecast-max-ghost"
                            style={{ height: `${maxHeight}%` }}
                          />
                          <div
                            className="forecast-bar"
                            style={{
                              height: `${avgHeight}%`,
                              background: aqiBarColor(day.avg),
                            }}
                          />
                        </div>
                        <span className="forecast-day">
                          {day.day.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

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
                <span>{t("Data sources:", "แหล่งข้อมูล:")}</span>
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
              ? t(
                  "Configure AQICN_TOKEN in Convex to pull live air-quality station readings.",
                  "ตั้งค่า AQICN_TOKEN ใน Convex เพื่อดึงข้อมูลสถานีคุณภาพอากาศสด",
                )
              : loadingAqi
                ? t(
                    "Fetching live air quality from aqicn.org/api...",
                    "กำลังดึงค่าคุณภาพอากาศสดจาก aqicn.org/api...",
                  )
                : t(
                    "Click Load to pull live station data from aqicn.org/api.",
                    "กดปุ่ม ดึงข้อมูล เพื่อรับค่าฝุ่นสดจาก aqicn.org/api",
                  )}
          </div>
        )}
      </article>

      {/* Garmin & Profile Personalization Context */}
      <article className="card">
        <div className="section-header" style={{ marginBottom: 12 }}>
          <div>
            <p className="section-kicker">
              {t("Adaptive Physiological Threshold", "เกณฑ์เตือนภัยเฉพาะบุคคล")}
            </p>
            <h2 className="section-title">
              {t("Garmin & Health Context", "บริบทสุขภาพและ Garmin")}
            </h2>
          </div>
          {userContext && (
            <span className={sensitivityClass}>
              {t("Sensitivity:", "ความไว:")}{" "}
              {translateSensitivity(userContext.cardiopulmonarySensitivity, isThai)}
            </span>
          )}
        </div>

        {userContext ? (
          <>
            <p
              style={{
                margin: "0 0 12px",
                fontSize: 14,
                color: "var(--navy)",
                fontWeight: 500,
              }}
            >
              {translateGarminContextSummary(userContext.summaryText, isThai)}
            </p>

            <div className="chip-grid" style={{ marginBottom: 12 }}>
              <span className="chip">
                {t("Alert threshold:", "เกณฑ์แจ้งเตือน:")}{" "}
                <strong>
                  AQI &gt; {userContext.recommendedAqiAlertThreshold}
                </strong>
              </span>
              <span className="chip">
                RHR: <strong>{userContext.restingHrBpm ?? "—"} bpm</strong>
              </span>
              <span className="chip">
                HRV:{" "}
                <strong>
                  {userContext.hrvLastNightMs ?? "—"} ms ({userContext.hrvTrend}
                  )
                </strong>
              </span>
              <span className="chip">
                SpO2: <strong>{userContext.spo2AvgPct ?? "—"}%</strong>
              </span>
              <span className="chip">
                {t("Resp", "การหายใจ")}:{" "}
                <strong>{userContext.respirationAvgBpm ?? "—"} brpm</strong>
              </span>
              <span className="chip">
                {t("Stress", "ความเครียด")}:{" "}
                <strong>{userContext.stressAvg ?? "—"}/100</strong>
              </span>
              <span className="chip">
                Body Battery:{" "}
                <strong>{userContext.bodyBatteryLatest ?? "—"}/100</strong>
              </span>
            </div>

            {userContext.sensitivityReasons.length > 0 && (
              <div>
                <div className="meta-label">
                  {t(
                    "Active physiological & profile signals",
                    "สัญญาณสุขภาพและโปรไฟล์ที่ใช้คำนวณเกณฑ์",
                  )}
                </div>
                <ul className="reason-list">
                  {userContext.sensitivityReasons.map((reason, idx) => (
                    <li key={idx}>{translateGarminReason(reason, isThai)}</li>
                  ))}
                </ul>
              </div>
            )}

            {showRawContext && (
              <details style={{ marginTop: 14 }}>
                <summary>
                  {t(
                    "Inspect raw api.garminData.getUserContext payload",
                    "ดูข้อมูลดิบจาก api.garminData.getUserContext",
                  )}
                </summary>
                <pre className="code-block">
                  {JSON.stringify(userContext, null, 2)}
                </pre>
              </details>
            )}
          </>
        ) : (
          <div className="empty-state">
            {t("Loading user context...", "กำลังโหลดบริบทสุขภาพ...")}
          </div>
        )}
      </article>
    </section>
  );
}
