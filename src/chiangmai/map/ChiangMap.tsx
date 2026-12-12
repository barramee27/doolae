import {
  ArrowUpRight,
  ChevronDown,
  Compass,
  Flame,
  Focus,
  Layers,
  MapPin,
  Minus,
  Mountain,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  districtAQI,
  districts,
  type Mode,
  type Readings,
  type Station,
  source,
  stations,
} from "../data.ts";
import { modeLabel } from "../labels.ts";
import { type Boundaries, flatPoint, historical, loadDistricts, paths, quality } from "./geography.ts";
import type { Scene } from "./scene.ts";
import "./map.css";

interface Props {
  thai: boolean;
  large: boolean;
  values: Readings;
  mode: Mode;
  selected: string;
  onSelect: (id: string) => void;
  onInfo: () => void;
  onStation: () => void;
}

type Status = "loading" | "ready" | "flat" | "missing";
type Picker = (id: string) => void;
type PinProps = Pick<Props, "thai" | "values" | "selected"> & { pick: Picker };

function StationPin({ station, thai, selected, values, pick }: PinProps & { station: Station }) {
  const { id } = station;
  const value = values.get(id)?.aqi ?? null;
  const { hue, label } = quality(value, thai);
  const place = thai ? station.name_th : station.name_en_doolae;
  const title = `${place} · ${id} · ${thai ? "ดัชนีคุณภาพอากาศไทย" : "Thai AQI"} ${value ?? "—"} · ${label}`;
  return (
    <button
      type="button"
      aria-label={title}
      aria-pressed={selected === id}
      title={title}
      className="cm-map-pin"
      onClick={() => pick(id)}
    >
      <span>
        <i style={{ backgroundColor: hue }} />
        {id} <b>{value ?? "—"}</b>
      </span>
      <small>{label}</small>
    </button>
  );
}

function HistoryMark({ count }: { count: number }) {
  return (
    <span className="cm-map-fire">
      <Flame size={15} aria-hidden />
      {count}
    </span>
  );
}

// These coordinates position text callouts. Leaders start at the projected sensor positions.
const offsets: Record<string, [number, number]> = {
  o31: [243, 51],
  "35t": [255, 137],
  "36t": [257, 211],
  o24: [64, 138],
  o59: [245, 296],
  o75: [60, 253],
};

function FlatMap({
  data,
  showFires,
  onDistrict,
  ...pinProps
}: PinProps & {
  data: Boundaries;
  showFires: boolean;
  onDistrict: Picker;
}) {
  const contours = useMemo(() => paths(data), [data]);
  return (
    <div className="cm-map-flat">
      <div className="cm-map-plate">
        <svg
          viewBox="0 0 320 390"
          aria-label={pinProps.thai ? "อำเภอในเชียงใหม่" : "Districts in Chiang Mai"}
        >
          <title>{pinProps.thai ? "เชียงใหม่" : "Chiang Mai"}</title>
          {contours.map(({ code, path }) => (
            // biome-ignore lint/a11y/useSemanticElements: A native button cannot represent an SVG district boundary.
            <path
              key={code}
              role="button"
              tabIndex={0}
              aria-label={
                districts.find((d) => d.code === code)?.[pinProps.thai ? "name_th" : "name_en"]
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onDistrict(code);
                }
              }}
              onClick={() => onDistrict(code)}
              d={path}
              fill={quality(districtAQI(code, pinProps.values), false).hue}
              fillRule="evenodd"
              stroke="#fff"
              strokeWidth="1.1"
            />
          ))}
          {stations.map(({ id, lng, lat }) => {
            const [x, y] = flatPoint(lng, lat);
            return (
              <g key={id} pointerEvents="none">
                <line x1={x} y1={y} x2={offsets[id][0]} y2={offsets[id][1]} stroke="#37585e" />
                <circle cx={x} cy={y} r="3" stroke="white" fill="#0f5254" />
              </g>
            );
          })}
        </svg>
        {showFires &&
          historical.map((d) => {
            const [x, y] = flatPoint(d.centroid_lng, d.centroid_lat);
            return (
              <div
                key={d.code}
                className="cm-map-flatfire"
                data-district={d.code}
                style={{ left: `${x / 3.2}%`, top: `${y / 3.9}%` }}
              >
                <HistoryMark count={d.hotspots_reported_2024_03_31} />
              </div>
            );
          })}
        {stations.map((station) => {
          const [x, y] = offsets[station.id];
          return (
            <div
              className="cm-map-flatpin"
              key={station.id}
              style={{ left: `${x / 3.2}%`, top: `${y / 3.9}%` }}
            >
              <StationPin {...pinProps} station={station} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ChiangMap(props: Props) {
  const { thai, large, mode, values, selected, onInfo } = props;
  const text = (en: string, th: string) => (thai ? th : en);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, retry] = useState(0);
  const [data, setData] = useState<Boundaries | null>(null);
  const [tilted, setTilted] = useState(true);
  const [showFires, setFires] = useState(false);
  const [district, setDistrict] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const scene = useRef<Scene | null>(null);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
    scene.current?.update(props.values);
  }, [props]);
  const pick = useCallback((id: string) => {
    setDistrict("");
    latest.current.onSelect(id);
    latest.current.onStation();
  }, []);

  useEffect(() => {
    if (attempt > 0) setTilted(true);
    const controller = new AbortController();
    const { signal } = controller;
    function fail() {
      if (signal.aborted) return;
      scene.current?.destroy();
      scene.current = null;
      setStatus("flat");
    }
    async function start() {
      const boundaries = await loadDistricts(signal);
      if (signal.aborted) return;
      setData(boundaries);
      if (!window.WebGL2RenderingContext || !navigator.onLine) {
        fail();
        return;
      }
      try {
        const { createScene, baseStyle } = await import("./scene.ts");
        if (signal.aborted) return;
        const style = await baseStyle(signal);
        if (signal.aborted || !root.current || !overlay.current) return;
        scene.current = createScene(
          root.current,
          overlay.current,
          boundaries,
          latest.current.values,
          style,
          {
            ready: () => {
              if (!signal.aborted) setStatus("ready");
            },
            failed: () => queueMicrotask(fail),
            pitch: setTilted,
            selectStation: pick,
            selectDistrict: setDistrict,
          },
        );
      } catch {
        fail();
      }
    }
    start().catch(() => {
      if (!signal.aborted) setStatus("missing");
    });
    return () => {
      controller.abort();
      scene.current?.destroy();
      scene.current = null;
    };
  }, [attempt, pick]);

  const pinProps = { thai, selected, values, pick };
  const selectedDistrict = districts.find((d) => d.code === district);
  const mean = districtAQI(district, values);
  const ready = status === "ready";
  const hint = text("Choose a station", "เลือกสถานี");
  const zoomIn = text("Zoom in", "ขยายแผนที่"),
    zoomOut = text("Zoom out", "ย่อแผนที่");
  const rotate = text("Rotate 45°", "หมุน 45°");
  return (
    <section
      className="cm-map-panel"
      data-large={large}
      aria-label={text("Chiang Mai dust map", "แผนที่ฝุ่นเชียงใหม่")}
    >
      <header className="cm-map-heading">
        <h2>{text("Chiang Mai dust map", "แผนที่ฝุ่นเชียงใหม่")}</h2>
        <span className="cm-map-badge" data-mode={mode}>
          {modeLabel(mode, thai)}
        </span>
      </header>
      <div className="cm-map-toolbar">
        <label className="cm-map-chooser">
          <MapPin size={18} aria-hidden />
          <select
            aria-label={hint}
            value=""
            onChange={(e) => {
              const id = e.currentTarget.value;
              if (id) {
                scene.current?.focus(id);
                pick(id);
              }
            }}
          >
            <option value="" disabled>
              {hint}
            </option>
            {stations.map((s) => (
              <option value={s.id} key={s.id}>
                {s.id} · {thai ? s.area_th : s.area_en} · AQI {values.get(s.id)?.aqi ?? "—"}
              </option>
            ))}
          </select>
          <ChevronDown size={17} aria-hidden />
        </label>
        {ready && (
          <div className="cm-map-tools">
            <button
              type="button"
              onClick={() => {
                setDistrict("");
                scene.current?.home();
              }}
            >
              <Focus size={17} aria-hidden />
              {text("City", "ตัวเมือง")}
            </button>
            <button
              type="button"
              onClick={() => {
                setDistrict("");
                scene.current?.overview();
              }}
            >
              <Layers size={17} aria-hidden />
              {text("Province", "ทั้งจังหวัด")}
            </button>
            <button
              type="button"
              className="cm-map-switch"
              aria-label={tilted ? text("Switch to 2D", "ดูแบบ 2 มิติ") : text("Switch to 3D", "ดูแบบ 3 มิติ")}
              onClick={() => scene.current?.tilt()}
            >
              {tilted ? "2D" : "3D"}
            </button>
          </div>
        )}
      </div>
      <div className="cm-map" data-ready={ready}>
        <div className="cm-map-stage" ref={root} aria-hidden={!ready} />
        <div ref={overlay} className="cm-map-markers" data-large={large} aria-hidden={!ready}>
          {historical.map((d) => (
            <div key={d.code} hidden={!showFires} data-cm-fire={d.code}>
              <span className="cm-map-tether" />
              <HistoryMark count={d.hotspots_reported_2024_03_31} />
            </div>
          ))}
          {stations.map((station) => (
            <div key={station.id} data-cm-pin={station.id}>
              <span className="cm-map-lead" />
              <StationPin {...pinProps} station={station} />
            </div>
          ))}
        </div>
        {ready && (
          <div className="cm-map-buttons">
            <button
              type="button"
              aria-label={rotate}
              title={rotate}
              onClick={() => scene.current?.turn()}
            >
              <Compass className="cm-map-compass" size={23} />
            </button>
            <button
              type="button"
              aria-label={zoomIn}
              title={zoomIn}
              onClick={() => scene.current?.zoom(1)}
            >
              <Plus size={21} />
            </button>
            <button
              type="button"
              aria-label={zoomOut}
              title={zoomOut}
              onClick={() => scene.current?.zoom(-1)}
            >
              <Minus size={21} />
            </button>
          </div>
        )}
        {!ready && data && (
          <FlatMap {...pinProps} data={data} showFires={showFires} onDistrict={setDistrict} />
        )}
        {!ready && !data && (
          <div className="cm-map-wait" role="status">
            {status === "missing"
              ? text("Boundaries unavailable. Select a station above.", "ไม่มีขอบเขตพื้นที่ กรุณาเลือกสถานีด้านบน")
              : text("Loading districts…", "กำลังโหลดอำเภอ…")}
          </div>
        )}
        {selectedDistrict && (
          <div className="cm-map-callout">
            <div>
              <b>{thai ? selectedDistrict.name_th : selectedDistrict.name_en}</b>
              <span>
                {mean !== null && `Thai AQI ${mean} · `}
                {quality(mean, thai).label}
              </span>
              {district === "5001" && (
                <small>{text("Mean of 35t and 36t", "ค่าเฉลี่ยของ 35t และ 36t")}</small>
              )}
            </div>
            <button type="button" aria-label={text("Close", "ปิด")} onClick={() => setDistrict("")}>
              <X size={18} />
            </button>
          </div>
        )}
      </div>
      {!ready && (
        <div className="cm-map-status" role="status">
          {status === "loading" ? (
            text("Loading 3D terrain…", "กำลังโหลดภูมิประเทศ 3 มิติ…")
          ) : (
            <>
              <span>
                {text(
                  "3D unavailable. Use the station view or retry with WebGL and internet access.",
                  "ใช้มุมมองสถานี หรือลองอีกครั้งเมื่อเชื่อมต่ออินเทอร์เน็ตและเปิด WebGL",
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  setStatus("loading");
                  retry((n) => n + 1);
                }}
              >
                <RefreshCw size={17} />
                {text("Retry", "ลองใหม่")}
              </button>
            </>
          )}
        </div>
      )}
      <div className="cm-map-legend">
        <b>{text("Thai AQI", "ดัชนีคุณภาพอากาศไทย")}</b>
        {source.aqi_bands.map((b) => (
          <span key={b.level}>
            <i style={{ backgroundColor: b.hue }} />
            {b.aqi_range} {quality(b.max_aqi ?? 201, thai).label}
          </span>
        ))}
        <span>
          <i style={{ backgroundColor: "#cbd5e1" }} />
          {quality(null, thai).label}
        </span>
      </div>
      <p className="cm-map-unit">
        {text(
          "Pin numbers show unitless Thai AQI, a different scale from US AQI. Column height shows 24-hour PM2.5 in µg/m³.",
          "ตัวเลขบนหมุดคือดัชนีคุณภาพอากาศไทย ไม่มีหน่วยและใช้เกณฑ์ต่างจากสหรัฐฯ ความสูงแท่งแสดง PM2.5 เฉลี่ย 24 ชั่วโมง (µg/m³)",
        )}
      </p>
      <div className="cm-map-bottom">
        <button
          type="button"
          aria-pressed={showFires}
          onClick={() => {
            if (!showFires) scene.current?.overview();
            setFires(!showFires);
          }}
        >
          <Flame size={17} />
          {text("Historical hotspots · 2024", "จุดความร้อนย้อนหลัง · 2567")}
        </button>
        <button type="button" onClick={onInfo}>
          <Mountain size={18} />
          {text("Why does haze linger?", "ทำไมฝุ่นจึงสะสม?")}
          <ArrowUpRight size={16} />
        </button>
      </div>
      {showFires && (
        <p className="cm-map-history">
          {text(
            "31 March 2024 · Four districts with the most reported hotspots. Counts are historical.",
            "31 มีนาคม 2567 · 4 อำเภอที่พบจุดความร้อนมากที่สุดในวันนั้น เป็นข้อมูลย้อนหลัง",
          )}{" "}
          {historical
            .map((d) => `${thai ? d.name_th : d.name_en} ${d.hotspots_reported_2024_03_31}`)
            .join(" · ")}
          .{" "}
          <a
            target="_blank"
            rel="noreferrer"
            href={source.chiang_mai_zones_and_hotspots.hotspot_evidence[0].source}
          >
            Bangkok Post
          </a>
        </p>
      )}
      <footer className="cm-map-credits">
        <a href="https://github.com/chingchai/OpenGISData-Thailand" target="_blank" rel="noreferrer">
          OpenGISData-Thailand / DOPA · CC BY 4.0
        </a>
        {ready && (
          <>
            {" "}
            ·{" "}
            <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noreferrer">
              Mapzen
            </a>{" "}
            ·{" "}
            <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
              OpenFreeMap
            </a>{" "}
            ·{" "}
            <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">
              © OpenMapTiles
            </a>{" "}
            ·{" "}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
              © OpenStreetMap
            </a>
          </>
        )}
      </footer>
    </section>
  );
}
