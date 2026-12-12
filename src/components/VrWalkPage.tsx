import { useState } from "react";
import {
  Compass,
  ExternalLink,
  Gamepad2,
  Glasses,
  Landmark,
  Maximize2,
  Minimize2,
  Mountain,
  RotateCw,
  TreePine,
  Wind,
} from "lucide-react";
import { translateAqiLevel, useI18n } from "../lib/i18n";

interface Props {
  aqiData?:
    | {
        reading: {
          aqi: number;
          pm25?: number;
          stationName: string;
        } | null;
        advisory: {
          aqiLevel: string;
          alertLevel: "clear" | "caution" | "warning";
          personalThreshold: number;
          exceedsPersonalThreshold: boolean;
        } | null;
      }
    | undefined;
}

const DESTINATIONS = [
  {
    id: "lake",
    titleEn: "Ang Kaew Reservoir",
    titleTh: "อ่างเก็บน้ำอ่างแก้ว",
    detailEn:
      "Lakeside walking loop at the foot of Doi Suthep with open water reflections and mountain views.",
    detailTh:
      "เส้นทางเดินริมอ่างเก็บน้ำเชิงดอยสุเทพ พร้อมเงาสะท้อนผิวน้ำและทิวทัศน์ภูเขา",
    Icon: Mountain,
  },
  {
    id: "campus",
    titleEn: "Chiang Mai University",
    titleTh: "มหาวิทยาลัยเชียงใหม่ (มช.)",
    detailEn:
      "Tree-lined campus avenues and shaded pedestrian paths framed by the western foothills.",
    detailTh:
      "ถนนร่มรื่นใต้แนวต้นไม้และทางเดินเท้าในรั้ว มช. ที่มีเชิงดอยสุเทพเป็นฉากหลัง",
    Icon: TreePine,
  },
  {
    id: "temple",
    titleEn: "Wat Phra That Doi Suthep",
    titleTh: "วัดพระธาตุดอยสุเทพ",
    detailEn:
      "Mountain-top viewpoints overlooking the Chiang Mai valley without the haze or climb.",
    detailTh:
      "จุดชมวิวยอดดอยมองเห็นแอ่งเมืองเชียงใหม่แบบไร้ฝุ่นควันและไม่ต้องเดินขึ้นเขา",
    Icon: Landmark,
  },
] as const;

export function VrWalkPage({ aqiData }: Props) {
  const { isThai, t } = useI18n();
  const [loaded, setLoaded] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const basePath = import.meta.env.BASE_URL.endsWith("/")
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
  const vrWalkUrl = `${basePath}doolae-vr-walk.html`;

  const reading = aqiData?.reading;
  const advisory = aqiData?.advisory;
  const aqiPillClass =
    advisory?.alertLevel === "warning"
      ? "pill-danger"
      : advisory?.alertLevel === "caution"
        ? "pill-warn"
        : "pill-good";

  const handleReload = () => {
    setLoaded(false);
    setReloadKey((k) => k + 1);
  };

  return (
    <div className="stack">
      <section className="card vr-card">
        <div className="section-header" style={{ marginBottom: 14 }}>
          <div>
            <p className="section-kicker">
              {t(
                "CHIANG MAI 3D & WEBXR · เดินเที่ยวเชียงใหม่ VR",
                "เชียงใหม่ 3D และ WEBXR · เดินเที่ยวเชียงใหม่ VR",
              )}
            </p>
            <h2 className="section-title">
              {t("Chiang Mai VR Walk", "เดินเที่ยวเชียงใหม่ VR")}
            </h2>
            <p className="section-desc">
              {t(
                "Explore Ang Kaew Reservoir, Chiang Mai University, and Wat Phra That Doi Suthep in interactive 3D or on a WebXR headset — a smoke-free indoor walk when Chiang Mai air quality is elevated.",
                "สำรวจอ่างแก้ว มหาวิทยาลัยเชียงใหม่ และวัดพระธาตุดอยสุเทพแบบ 3D อินเทอร์แอกทีฟหรือผ่านแว่น WebXR — เดินออกกำลังกายในร่มแบบไร้ฝุ่นควันในวันที่ค่าฝุ่นเชียงใหม่สูง",
              )}
            </p>
          </div>

          <div className="btn-row">
            {reading && (
              <span className={`pill ${aqiPillClass}`}>
                <Wind size={12} />
                {t("Outdoor AQI", "AQI ภายนอก")} {reading.aqi}
                {advisory?.exceedsPersonalThreshold
                  ? t(
                      " · Smoke-Free Indoor Mode",
                      " · โหมดเดินในร่มปลอดฝุ่น",
                    )
                  : ` · ${
                      advisory?.aqiLevel
                        ? translateAqiLevel(advisory.aqiLevel, isThai)
                        : reading.stationName
                    }`}
              </span>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              {expanded
                ? t("Standard Height", "ขนาดปกติ")
                : t("Theater Height", "ขยายเต็มจอ")}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleReload}
              title={t("Reload the 3D WebGL scene", "โหลดฉาก 3D WebGL ใหม่")}
            >
              <RotateCw size={14} />
              {t("Reload", "โหลดใหม่")}
            </button>
            <a
              className="btn btn-primary btn-sm"
              href={vrWalkUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={t(
                "Open Doolae VR Walk in a dedicated browser tab (recommended for VR headsets)",
                "เปิด Doolae VR Walk ในแท็บใหม่ (แนะนำสำหรับแว่น VR)",
              )}
            >
              <ExternalLink size={14} />
              {t("Open Full Tab", "เปิดแท็บเต็มจอ")}
            </a>
          </div>
        </div>

        <div className={`vr-stage ${expanded ? "vr-stage-expanded" : ""}`}>
          {!loaded && (
            <div className="vr-loading" role="status" aria-live="polite">
              <Compass size={26} className="spin" />
              <div>
                <strong>
                  {t(
                    "Preparing Chiang Mai VR Walk…",
                    "กำลังเตรียมฉากเดินเที่ยวเชียงใหม่ VR…",
                  )}
                </strong>
                <p>
                  {t(
                    "Loading WebGL 2 terrain, relief data & 3D landmarks",
                    "กำลังโหลดภูมิประเทศ WebGL 2 และแลนด์มาร์ก 3D",
                  )}
                </p>
              </div>
            </div>
          )}

          <iframe
            key={reloadKey}
            src={vrWalkUrl}
            title="Doolae Chiang Mai VR Walk (เดินเที่ยวเชียงใหม่ VR)"
            className={`vr-iframe ${loaded ? "vr-iframe-ready" : ""}`}
            allow="xr-spatial-tracking; fullscreen; gyroscope; accelerometer; gamepad"
            onLoad={() => setLoaded(true)}
          />
        </div>
      </section>

      <section className="card">
        <div className="section-header" style={{ marginBottom: 14 }}>
          <div>
            <p className="section-kicker">
              {t("INCLUDED CHIANG MAI SCENES", "ฉากเชียงใหม่ที่รวมอยู่")}
            </p>
            <h3 className="section-title">
              {t(
                "3 Virtual Landmarks & Walk Controls",
                "3 แลนด์มาร์กเสมือนจริงและวิธีควบคุม",
              )}
            </h3>
          </div>
          <span className="pill pill-info">
            <Glasses size={12} />
            WebGL 2 · WebXR · EN / TH
          </span>
        </div>

        <div className="vr-info-grid">
          {DESTINATIONS.map(
            ({ id, titleEn, titleTh, detailEn, detailTh, Icon }) => (
              <div key={id} className="briefing-tile">
                <div className="briefing-tile-head">
                  <Icon size={15} color="#0f766e" />
                  <span>{isThai ? titleTh : titleEn}</span>
                </div>
                <div className="vr-place-th">{isThai ? titleEn : titleTh}</div>
                <p>{isThai ? detailTh : detailEn}</p>
              </div>
            ),
          )}

          <div className="briefing-tile">
            <div className="briefing-tile-head">
              <Gamepad2 size={15} color="#0f766e" />
              <span>
                {t("Controls & VR Headset", "การควบคุมและแว่น VR")}
              </span>
            </div>
            <p>
              <strong>{t("Screen:", "หน้าจอ:")}</strong>{" "}
              {t(
                "Drag to look around · Joystick, tap path, or WASD to walk · ←/→ turn · R resets view.",
                "ลากเพื่อมองรอบตัว · ใช้จอยสติ๊ก แตะทางเดิน หรือปุ่ม WASD เพื่อเดิน · ←/→ หันซ้ายขวา · R รีเซ็ตมุมมอง",
              )}
            </p>
            <p style={{ marginTop: 6 }}>
              <strong>{t("WebXR VR:", "แว่น WebXR VR:")}</strong>{" "}
              {t(
                "Left stick moves, right stick turns, trigger advances viewpoint, grip switches place.",
                "ก้านซ้ายเดิน ก้านขวาหัน ปุ่มทริกเกอร์เปลี่ยนจุดชมวิว ปุ่มกริปเปลี่ยนสถานที่",
              )}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
