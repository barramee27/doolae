import {
  Activity,
  ArrowUpRight,
  Bot,
  Droplets,
  Glasses,
  MapPin,
  Sparkles,
  Thermometer,
  Watch,
  Wind,
} from "lucide-react";
import { getUsAqiVisualBand } from "../lib/chiangMaiData";
import { translateSensitivity, useI18n } from "../lib/i18n";
import { AngKaewDoiSuthepScene, AqiArcGauge } from "./HugCoeurArtwork";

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
          measuredAt?: string;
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
  aqicnConfigured?: boolean;
  onOpenMap: () => void;
  onOpenCoach: () => void;
  onOpenGarmin: () => void;
  onOpenVrWalk?: () => void;
}

export function HeroStatusBanner({
  aqiData,
  aqicnConfigured,
  onOpenMap,
  onOpenCoach,
  onOpenGarmin,
  onOpenVrWalk,
}: Props) {
  const { isThai, t } = useI18n();
  const reading = aqiData?.reading;
  const advisory = aqiData?.advisory;
  const exposure = aqiData?.exposure;
  const userContext = aqiData?.userContext;
  const isLoading = aqiData === undefined;
  const isUnconfigured =
    (aqiData !== undefined && aqiData.aqicnConfigured === false) ||
    aqicnConfigured === false;
  const isLiveConfigured =
    aqiData?.aqicnConfigured ?? aqicnConfigured ?? false;

  const band = getUsAqiVisualBand(reading?.aqi ?? null, isThai);
  const sensitivityLabel = userContext
    ? translateSensitivity(userContext.cardiopulmonarySensitivity, isThai)
    : t("Standard", "ปกติ");

  const tone: "danger" | "warn" | "good" | "info" = !advisory
    ? "info"
    : advisory.alertLevel === "warning"
      ? "danger"
      : advisory.alertLevel === "caution"
        ? "warn"
        : "good";

  const localizedAlertBadge =
    tone === "danger"
      ? t("Protect Airways", "ควรป้องกันทางเดินหายใจ")
      : tone === "warn"
        ? t("Moderate Caution", "ระมัดระวังปานกลาง")
        : tone === "good"
          ? t("Good to Go", "อากาศดี ออกกำลังได้")
          : isLoading
            ? t("Loading AQI", "กำลังโหลด AQI")
            : isUnconfigured
              ? t("AQI Unconfigured", "ยังไม่ตั้งค่า AQI")
              : t("No AQI Data", "ยังไม่มีข้อมูล AQI");

  const alertToneClass = `pill-${tone}`;

  return (
    <section className="da-card da-hero">
      {/* Illustrated Doi Suthep & Ang Kaew Lake Hero Scene */}
      <div className="da-scene">
        <AngKaewDoiSuthepScene level={band.level} />

        <div className="da-place">
          <div className="da-place-title">
            <MapPin size={18} aria-hidden="true" />
            <strong>
              {reading?.stationName ??
                t("Chiang Mai · AQICN", "เชียงใหม่ · AQICN")}
            </strong>
          </div>
          <span className={`da-badge ${isLiveConfigured ? "live" : "snapshot"}`}>
            <i />
            {isLiveConfigured
              ? t("Live AQICN", "ข้อมูลสด AQICN")
              : t("AQICN Unset", "ยังไม่ตั้งค่า AQICN")}
          </span>
        </div>

        <AqiArcGauge
          aqi={reading ? reading.aqi : null}
          scaleLabel={t("US AQI", "ค่า AQI")}
          statusLabel={
            !reading && isUnconfigured
              ? t("AQICN token needed", "ต้องตั้งค่าโทเค็น AQICN")
              : !reading && !isLoading
                ? t("No station loaded", "ยังไม่ได้โหลดสถานี")
                : band.label
          }
          hue={band.hue}
          ink={band.ink}
        />

        <button type="button" className="da-see-map" onClick={onOpenMap}>
          {t("View 3D map", "ดูแผนที่ 3D")}
          <ArrowUpRight size={17} aria-hidden="true" />
        </button>
      </div>

      {/* 3-Column Core Stats Row (PM2.5 · Temperature · Humidity) */}
      <div className="da-stats">
        <div>
          <span>
            <Wind size={17} aria-hidden="true" />
            PM2.5
          </span>
          <strong>
            {exposure ? exposure.outdoorPm25UgM3 : (reading?.pm25 ?? "—")}{" "}
            <small>µg/m³</small>
          </strong>
        </div>
        <div>
          <span>
            <Thermometer size={17} aria-hidden="true" />
            {t("Temperature", "อุณหภูมิ")}
          </span>
          <strong>
            {reading?.temperatureC !== undefined ? reading.temperatureC : "—"}{" "}
            <small>°C</small>
          </strong>
        </div>
        <div>
          <span>
            <Droplets size={17} aria-hidden="true" />
            {t("Humidity", "ความชื้น")}
          </span>
          <strong>
            {reading?.humidityPct !== undefined ? reading.humidityPct : "—"}{" "}
            <small>%</small>
          </strong>
        </div>
      </div>

      {/* Personalized Threshold + Garmin Summary Strip */}
      <div className="da-hero-personal">
        <div className="da-hero-pills">
          <span className={`pill ${alertToneClass}`}>{localizedAlertBadge}</span>
          <span className="pill">
            <Activity size={13} />
            {t("Your limit:", "ขีดจำกัดของคุณ:")}{" "}
            <strong>
              AQI {userContext?.recommendedAqiAlertThreshold ?? 100}
            </strong>{" "}
            ({sensitivityLabel})
          </span>
          {exposure && (
            <span className="pill">
              WHO: <strong>{exposure.whoMultiple}×</strong>
            </span>
          )}
          <span className="pill">
            <Watch size={13} />
            {userContext?.connected
              ? `HRV ${userContext.hrvLastNightMs ?? "—"}ms · SpO2 ${userContext.spo2AvgPct ?? "—"}%`
              : t("Garmin not linked", "ยังไม่เชื่อม Garmin")}
          </span>
        </div>

        <p className="da-hero-headline">
          {advisory
            ? isThai
              ? advisory.alertLevel === "warning"
                ? `แจ้งเตือนเฉพาะบุคคล: ค่า AQI ${reading?.aqi ?? ""} เกินขีดจำกัดของคุณ (${advisory.personalThreshold})`
                : advisory.alertLevel === "caution"
                  ? `ค่าฝุ่นปานกลาง (AQI ${reading?.aqi ?? ""}) — ควรลดกิจกรรมหนักกลางแจ้ง`
                  : `อากาศอยู่ในเกณฑ์ปลอดภัยตามโปรไฟล์สุขภาพของคุณ (AQI ${reading?.aqi ?? ""})`
              : advisory.headline
            : isLoading
              ? t(
                  "Connecting live Chiang Mai air quality & your Garmin recovery baseline...",
                  "กำลังเชื่อมต่อข้อมูลคุณภาพอากาศสดของเชียงใหม่และค่าสุขภาพ Garmin...",
                )
              : isUnconfigured
                ? t(
                    "Live air-quality data is not configured yet — set AQICN_TOKEN in Convex to enable live Chiang Mai stations.",
                    "ยังไม่ได้ตั้งค่าข้อมูลคุณภาพอากาศสด — ตั้งค่า AQICN_TOKEN ใน Convex เพื่อโหลดสถานีเชียงใหม่แบบเรียลไทม์",
                  )
                : t(
                    "Load a station below or use GPS to check live air quality before heading outdoors.",
                    "เลือกสถานีด้านล่างหรือใช้ GPS เพื่อตรวจสอบคุณภาพอากาศสดก่อนออกจากบ้าน",
                  )}
        </p>

        {advisory && advisory.reasons.length > 0 && (
          <div className="da-hero-why">
            <Sparkles size={14} color="#0f766e" style={{ flexShrink: 0 }} />
            <span>
              <strong>{t("Why this threshold:", "เหตุผลของเกณฑ์นี้:")}</strong>{" "}
              {advisory.reasons.join(" · ")}
            </span>
          </div>
        )}

        <div className="btn-row" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="da-primary"
            onClick={onOpenCoach}
          >
            <Bot size={16} />
            {t("Ask Doolae AI Coach", "ถามโค้ช AI ดูแล")}
          </button>
          {onOpenVrWalk && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenVrWalk}
            >
              <Glasses size={15} />
              {advisory?.exceedsPersonalThreshold
                ? t("Take Smoke-Free VR Walk", "เดิน VR ปลอดฝุ่น")
                : t("Chiang Mai VR Walk", "เดินเที่ยวเชียงใหม่ VR")}
            </button>
          )}
          {userContext && !userContext.connected && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={onOpenGarmin}
            >
              <Watch size={15} />
              {t("Connect Garmin", "เชื่อมต่อ Garmin")}
            </button>
          )}
        </div>
      </div>

      {/* Data Source Footer */}
      <div className="da-data-line">
        <span>
          AQICN ·{" "}
          {reading?.measuredAt ??
            t("Live station feed", "ฟีดสถานีตรวจวัดสด")}
        </span>
        <span>
          {t(
            "Personalized via Garmin + Health Profile",
            "ปรับเกณฑ์เฉพาะบุคคลจาก Garmin และโปรไฟล์สุขภาพ",
          )}
        </span>
      </div>
    </section>
  );
}
