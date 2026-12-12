import { ArrowUpRight, ChevronDown, Droplets, MapPin, ThermometerSun, Wind } from "lucide-react";
import { type Mode, type Readings, stations } from "./data";
import { Reservoir } from "./Landmarks";
import { band, bands } from "./rules";
import { bandName, modeLabel } from "./labels";
import { useWeather } from "./airState";

export function Badge({ mode, thai }: { mode: Mode; thai: boolean }) {
  return (
    <span className={`da-badge ${mode}`}>
      <i />
      {modeLabel(mode, thai)}
    </span>
  );
}
export function AirGauge({ aqi, thai }: { aqi: number | null; thai: boolean }) {
  const level = band(aqi);
  const sector = bands[level];
  const rangeEnd = [25, 50, 100, 200, 300];
  const from = rangeEnd[level - 1] ?? 0;
  const pin = Math.max(
    0,
    Math.min(1, (level + Math.min(1, ((aqi ?? 0) - from) / (rangeEnd[level] - from))) / 5),
  );
  return (
    <div className="da-gauge">
      <svg viewBox="0 0 220 120" aria-hidden="true">
        {bands.map((b, i) => (
          <path
            key={b.hue}
            d="M10 110 A100 100 0 0 1 210 110"
            pathLength="100"
            fill="none"
            stroke={b.hue}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray="16 100"
            strokeDashoffset={-(i * 20 + 2)}
          />
        ))}
        {sector && (
          <circle
            cx={110 - 100 * Math.cos(pin * Math.PI)}
            cy={110 - 100 * Math.sin(pin * Math.PI)}
            r="8"
            fill={sector.ink}
            stroke="white"
            strokeWidth="3"
          />
        )}
      </svg>
      <span>{thai ? "AQI ไทย" : "Thai AQI"}</span>
      <strong>{aqi ?? "—"}</strong>
      <b style={{ color: sector?.ink }}>
        <i style={{ backgroundColor: sector?.hue }} />
        {bandName(level, thai)}
      </b>
    </div>
  );
}
interface Props {
  thai: boolean;
  selected: string;
  mode: Mode;
  values: Readings;
  onSelect: (id: string) => void;
  onMap: () => void;
}
export default function Hero({ thai, selected, values, mode, onSelect, onMap }: Props) {
  const reading = values.get(selected);
  const aqi = reading?.aqi ?? null;
  const weather = useWeather(selected);
  const station = stations.find((s) => s.id === selected);
  return (
    <section className="da-card da-hero">
      <div className="da-scene">
        <Reservoir level={band(aqi)} />
        <div className="da-place">
          <label>
            <MapPin size={20} />
            <strong>{thai ? station?.name_th : station?.name_en_doolae}</strong>
            <ChevronDown size={17} />
            <select
              aria-label={thai ? "สถานีวัดอากาศ" : "Air monitoring station"}
              value={selected}
              onChange={(e) => onSelect(e.target.value)}
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {thai ? s.name_th : s.name_en_doolae} · {s.id}
                </option>
              ))}
            </select>
          </label>
          <Badge mode={mode} thai={thai} />
        </div>
        <AirGauge aqi={aqi} thai={thai} />
        <button type="button" className="da-see-map" onClick={onMap}>
          {thai ? "ดูแผนที่ 3D" : "View 3D map"}
          <ArrowUpRight size={18} />
        </button>
      </div>
      <div className="da-stats">
        <div>
          <span>
            <Wind />
            PM2.5
          </span>
          <strong>
            {reading?.pm?.toFixed(1) ?? "—"} <small>µg/m³</small>
          </strong>
        </div>
        <div>
          <span>
            <ThermometerSun />
            {thai ? "อุณหภูมิ" : "Temperature"}
          </span>
          <strong>
            {weather?.temp?.toFixed(1) ?? "—"} <small>°C</small>
          </strong>
        </div>
        <div>
          <span>
            <Droplets />
            {thai ? "ความชื้น" : "Humidity"}
          </span>
          <strong>
            {weather?.humidity ?? "—"} <small>%</small>
          </strong>
        </div>
      </div>
      <div className="da-data-line da-caption">
        <span>
          {mode === "sim"
            ? thai
              ? "ค่าฝุ่นจำลอง"
              : "Simulated air"
            : reading
              ? `Air4Thai · ${reading.date} ${reading.time} ICT`
              : thai
                ? "ไม่มีค่าอากาศ"
                : "Air unavailable"}
        </span>
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          {thai ? "อากาศ" : "Weather"} · Open-Meteo {weather?.time.slice(11)}
        </a>
      </div>
    </section>
  );
}

export function Nearby({
  values,
  thai,
  select,
}: {
  values: Readings;
  thai: boolean;
  select: (id: string) => void;
}) {
  return (
    <section className="da-card da-near">
      <header>
        <h2>{thai ? "สถานีในเชียงใหม่" : "Chiang Mai stations"}</h2>
        <span>{thai ? "AQI ไทย" : "Thai AQI"}</span>
      </header>
      <div>
        {stations.map((s) => {
          const aqi = values.get(s.id)?.aqi ?? null;
          const level = band(aqi);
          const label = bandName(level, thai);
          return (
            <button type="button" onClick={() => select(s.id)} key={s.id}>
              <span>
                <b>{thai ? s.name_th : s.name_en_doolae}</b>
                <small>
                  {s.id} · {label}
                </small>
              </span>
              <strong
                style={{
                  backgroundColor: `${bands[level]?.hue ?? "#cbd5e1"}25`,
                  color: bands[level]?.ink,
                }}
              >
                {aqi ?? "—"}
              </strong>
            </button>
          );
        })}
      </div>
    </section>
  );
}
