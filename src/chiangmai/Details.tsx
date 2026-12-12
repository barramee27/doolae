import { useEffect, useRef, type ReactNode } from "react";
import { ExternalLink, Phone, X } from "lucide-react";
import { source, stations, type Mode, type Readings } from "./data";
import type { Preferences } from "./usePrefs";
import { Badge } from "./Hero";
import { bandName } from "./labels";
import { band } from "./rules";
import Advice from "./Advice";

export function Emergency({ thai }: { thai: boolean }) {
  return (
    <a
      href="tel:1669"
      className="da-emergency"
      aria-label={thai ? "โทรฉุกเฉิน 1669" : "Emergency call 1669"}
    >
      <Phone size={16} />
      1669<span>{thai ? "ฉุกเฉิน" : "Emergency"}</span>
    </a>
  );
}
export function Sheet({
  title,
  children,
  close,
  thai,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  thai: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog?.showModal();
    return () => {
      dialog?.close();
      document.body.style.overflow = before;
    };
  }, []);
  return (
    <dialog className="da-sheet" ref={ref} onCancel={close} aria-labelledby="sheetTitle">
      <div className="da-sheet-top">
        <h2 id="sheetTitle">{title}</h2>
        <button type="button" aria-label={thai ? "ปิด" : "Close"} onClick={close}>
          <X size={20} />
        </button>
      </div>
      {children}
      <div className="da-rescue">
        <Emergency thai={thai} />
      </div>
    </dialog>
  );
}

interface StationProps {
  close: () => void;
  prefs: Preferences;
  mode: Mode;
  level: number | null;
  values: Readings;
  selected: string;
}
export function StationDetails({ prefs, close, mode, level, values, selected }: StationProps) {
  const { thai } = prefs;
  const s = stations.find((st) => st.id === selected);
  if (!s) return null;
  const value = values.get(selected);
  const aqi = value?.aqi ?? null;
  return (
    <Sheet close={close} title={thai ? s.name_th : s.name_en_doolae} thai={thai}>
      <p>
        {thai ? s.name_en_doolae : s.name_th} · {s.id}
      </p>
      <div className="da-data-line">
        <Badge mode={mode} thai={thai} />
        <small>
          {mode === "sim"
            ? thai
              ? "ไม่มีเวลาตรวจวัดจริง"
              : "No observation time"
            : value
              ? `${value.date} ${value.time} ICT`
              : "—"}
        </small>
      </div>
      <div className="da-readings">
        <div>
          {thai ? "AQI ไทย" : "Thai AQI"} <strong>{aqi ?? "—"}</strong>
          {bandName(band(aqi), thai)}
        </div>
        <div>
          PM2.5 <strong>{value?.pm?.toFixed(1) ?? "—"}</strong>µg/m³
        </div>
      </div>
      <Advice prefs={prefs} level={level} compact sim={mode === "sim"} />
    </Sheet>
  );
}
export function Basin({ thai, close }: { thai: boolean; close: () => void }) {
  const { topography, hotspot_evidence } = source.chiang_mai_zones_and_hotspots;
  const citations = thai
    ? ["มหาวิทยาลัยเชียงใหม่", "งานวิจัยแอ่งเชียงใหม่–ลำพูน", "Frontiers · ชั้นผสมอากาศ"]
    : ["Chiang Mai University", "Chiang Mai–Lamphun basin study", "Frontiers · Mixing height"];
  return (
    <Sheet
      close={close}
      title={thai ? "ทำไมฝุ่น PM2.5 จึงสะสมในเชียงใหม่" : "Why Chiang Mai traps PM2.5"}
      thai={thai}
    >
      <p>
        {thai
          ? "จุดต่ำสุดของแอ่งเชียงใหม่–ลำพูนอยู่สูงจากระดับทะเลประมาณ 310 เมตร มีแนวเขาสูงกว่า 1,000 เมตรล้อมรอบ เมื่อลมอ่อน ฝุ่นจึงกระจายออกจากแอ่งได้ยาก"
          : "The floor of the Chiang Mai–Lamphun basin sits about 310 m above sea level. Peaks over 1,000 m surround the valley. When winds are light, it is hard for smoke to escape."}
      </p>
      <p>
        {thai
          ? "ช่วงฤดูแล้ง อากาศอุ่นอาจครอบอากาศเย็นใกล้พื้นดิน ทำให้อากาศผสมกันได้น้อย ฝุ่นจากการจราจร ไฟป่า และการเผาในที่โล่งจึงสะสมได้ โดยเฉพาะเดือนกุมภาพันธ์ถึงมีนาคม"
          : "In the dry season, warmer air can sit above cool air near the ground. This temperature inversion limits vertical mixing. Traffic, forest fires and agricultural burning add particles that can accumulate, especially in February and March."}
      </p>
      <strong>{thai ? "แหล่งข้อมูลจาก Exa" : "Research found with Exa"}</strong>
      {citations.map((title, i) => (
        <a key={title} className="da-link" href={topography[i].source} rel="noreferrer" target="_blank">
          {title}
          <ExternalLink size={15} />
        </a>
      ))}
      <details>
        <summary>{thai ? "ข้อมูลจุดความร้อนย้อนหลัง ปี 2567" : "Historical hotspots · 2024"}</summary>
        <p>
          {thai
            ? "วันที่ 31 มีนาคม 2567 มีรายงานจุดความร้อน 90 จุดใน 17 อำเภอ รวมถึงเชียงดาว 16 จุด และฮอด 11 จุด ใช้ดูบริบทฤดูเผาในอดีตเท่านั้น"
            : "On 31 March 2024, 90 hotspots were reported across 17 districts, including 16 in Chiang Dao and 11 in Hot. These historic counts describe that day only."}
        </p>
        <a href={hotspot_evidence[0].source} className="da-link" target="_blank" rel="noreferrer">
          Bangkok Post <ExternalLink size={15} />
        </a>
      </details>
      <p className="da-caption">
        {thai
          ? "หมายเหตุ สถานี 35t อยู่ในเขต 5007 ตามเส้นขอบเขตฉบับย่อ แต่ทะเบียนสถานีระบุเขต 5001 แผนที่ใช้พิกัดเดิม และใช้ 35t กับ 36t หาค่าเฉลี่ยอำเภอเมืองตามทะเบียน"
          : "Station 35t falls within 5007 in the simplified boundaries. The catalog assigns it to 5001. We keep its coordinates and average 35t with 36t for the city, following the catalog."}
      </p>
    </Sheet>
  );
}
