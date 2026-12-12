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
    detail:
      "Lakeside walking loop at the foot of Doi Suthep with open water reflections and mountain views.",
    Icon: Mountain,
  },
  {
    id: "campus",
    titleEn: "Chiang Mai University",
    titleTh: "มหาวิทยาลัยเชียงใหม่ (มช.)",
    detail:
      "Tree-lined campus avenues and shaded pedestrian paths framed by the western foothills.",
    Icon: TreePine,
  },
  {
    id: "temple",
    titleEn: "Wat Phra That Doi Suthep",
    titleTh: "วัดพระธาตุดอยสุเทพ",
    detail:
      "Mountain-top viewpoints overlooking the Chiang Mai valley without the haze or climb.",
    Icon: Landmark,
  },
] as const;

export function VrWalkPage({ aqiData }: Props) {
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
              CHIANG MAI 3D &amp; WEBXR · เดินเที่ยวเชียงใหม่ VR
            </p>
            <h2 className="section-title">Chiang Mai VR Walk</h2>
            <p className="section-desc">
              Explore Ang Kaew Reservoir, Chiang Mai University, and Wat Phra
              That Doi Suthep in interactive 3D or on a WebXR headset — a
              smoke-free indoor walk when Chiang Mai air quality is elevated.
            </p>
          </div>

          <div className="btn-row">
            {reading && (
              <span className={`pill ${aqiPillClass}`}>
                <Wind size={12} />
                Outdoor AQI {reading.aqi}
                {advisory?.exceedsPersonalThreshold
                  ? " · Smoke-Free Indoor Mode"
                  : ` · ${advisory?.aqiLevel ?? reading.stationName}`}
              </span>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              {expanded ? "Standard Height" : "Theater Height"}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleReload}
              title="Reload the 3D WebGL scene"
            >
              <RotateCw size={14} />
              Reload
            </button>
            <a
              className="btn btn-primary btn-sm"
              href={vrWalkUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open Doolae VR Walk in a dedicated browser tab (recommended for VR headsets)"
            >
              <ExternalLink size={14} />
              Open Full Tab
            </a>
          </div>
        </div>

        <div
          className={`vr-stage ${expanded ? "vr-stage-expanded" : ""}`}
        >
          {!loaded && (
            <div className="vr-loading" role="status" aria-live="polite">
              <Compass size={26} className="spin" />
              <div>
                <strong>Preparing Chiang Mai VR Walk…</strong>
                <p>Loading WebGL 2 terrain, relief data &amp; 3D landmarks</p>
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
            <p className="section-kicker">INCLUDED CHIANG MAI SCENES</p>
            <h3 className="section-title">
              3 Virtual Landmarks &amp; Walk Controls
            </h3>
          </div>
          <span className="pill pill-info">
            <Glasses size={12} />
            WebGL 2 · WebXR Ready · EN / TH
          </span>
        </div>

        <div className="vr-info-grid">
          {DESTINATIONS.map(({ id, titleEn, titleTh, detail, Icon }) => (
            <div key={id} className="briefing-tile">
              <div className="briefing-tile-head">
                <Icon size={15} color="#0f766e" />
                <span>{titleEn}</span>
              </div>
              <div className="vr-place-th">{titleTh}</div>
              <p>{detail}</p>
            </div>
          ))}

          <div className="briefing-tile">
            <div className="briefing-tile-head">
              <Gamepad2 size={15} color="#0f766e" />
              <span>Controls &amp; VR Headset</span>
            </div>
            <p>
              <strong>Screen:</strong> Drag to look around · Joystick, tap path,
              or <code>WASD</code> to walk · <code>←</code>/<code>→</code> turn
              · <code>R</code> resets view.
            </p>
            <p style={{ marginTop: 6 }}>
              <strong>WebXR VR:</strong> Left stick moves, right stick turns,
              trigger advances viewpoint, grip switches place.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
