import { useEffect, useRef, useState } from "react";
import {
  Building2,
  ChevronRight,
  Compass,
  Expand,
  Layers,
  Minus,
  Mountain,
  Plus,
  RotateCw,
  Shrink,
  Waves,
} from "lucide-react";
import { landscape, type World } from "./world";
import type { View } from "./geo";
import "./doi.css";

const places = [
  ["view", Layers, "Overview", "ภาพรวม"],
  ["temple", Mountain, "Doi Suthep", "ดอยสุเทพ"],
  ["campus", Building2, "CMU", "มช."],
  ["lake", Waves, "Ang Kaew", "อ่างแก้ว"],
] as const;
export default function Doi({ thai }: { thai: boolean }) {
  const mount = useRef<HTMLDivElement>(null);
  const ref = useRef<World | null>(null);
  const [ready, set] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, refresh] = useState(0);
  const [focus, select] = useState<View>("view");
  const [full, expand] = useState(false);
  const t = (en: string, th: string) => (thai ? th : en);
  useEffect(() => {
    if (!full) return;
    const previous = document.body.style.overflow;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", esc);
    };
  }, [full]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: retry a failed context only on request.
  useEffect(() => {
    const abort = new AbortController();
    if (!mount.current) return;
    const fail = () => {
      if (!abort.signal.aborted) set("error");
    };
    set("loading");
    landscape(mount.current, abort.signal, fail)
      .then((world) => {
        if (abort.signal.aborted) {
          world.dispose();
          return;
        }
        ref.current = world;
        set("ready");
        const viewport = mount.current?.getBoundingClientRect();
        if (
          viewport &&
          viewport.top > 150 &&
          viewport.bottom > window.innerHeight - 74 &&
          window.scrollY < 20
        ) {
          window.scrollBy({
            top: Math.min(viewport.top - 138, viewport.bottom - window.innerHeight + 86),
          });
        }
      })
      .catch(fail);
    return () => {
      abort.abort();
      ref.current?.dispose();
      ref.current = null;
    };
  }, [attempt]);
  function visit(site: View) {
    select(site);
    ref.current?.jump(site);
  }
  const name = {
    view: t("Doi Suthep & Chiang Mai University", "ดอยสุเทพและมหาวิทยาลัยเชียงใหม่"),
    temple: t("Wat Phra That Doi Suthep", "วัดพระธาตุดอยสุเทพ"),
    campus: t("CMU clock tower", "หอนาฬิกา มช."),
    lake: t("Ang Kaew Reservoir", "อ่างแก้ว มช."),
  }[focus];
  return (
    <section className="dt-card da-card" data-full={full}>
      <div className="dt-buttons">
        {places.map(([site, Icon, en, th]) => (
          <button
            type="button"
            key={site}
            disabled={ready !== "ready"}
            aria-pressed={site === focus}
            onClick={() => visit(site)}
          >
            <Icon size={17} />
            {t(en, th)}
          </button>
        ))}
      </div>
      <div className="dt-stage" data-state={ready}>
        <div className="dt-viewport" ref={mount}>
          <div className="dt-labels">
            {places.slice(1).map(([site, , en, th]) => (
              <button hidden data-site={site} type="button" key={site} onClick={() => visit(site)}>
                <i />
                {t(en, th)}
                <ChevronRight size={13} />
              </button>
            ))}
          </div>
        </div>
        {ready !== "ready" ? (
          <div className="dt-loading" role="status">
            <Mountain size={32} />
            {ready === "loading"
              ? t("Preparing the mountain…", "กำลังสร้างภูมิประเทศ…")
              : t(
                  "3D needs WebGL and map data. Try again or use the air map.",
                  "ต้องใช้ WebGL และข้อมูลแผนที่ ลองใหม่หรือเปิดแผนที่ฝุ่น",
                )}
            {ready === "error" && (
              <>
                <button type="button" onClick={() => refresh(attempt + 1)}>
                  {t("Retry", "ลองใหม่")}
                </button>
                <a href="#air-map">{t("Air map", "แผนที่ฝุ่น")}</a>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="dt-side">
              <button
                type="button"
                aria-label={t("Expand or exit", "ขยายหรือย่อ")}
                onClick={() => expand(!full)}
              >
                {full ? <Shrink /> : <Expand />}
              </button>
              <button
                type="button"
                aria-label={t("Zoom in", "ขยาย")}
                onClick={() => ref.current?.zoom(0.62)}
              >
                <Plus />
              </button>
              <button
                type="button"
                aria-label={t("Zoom out", "ย่อ")}
                onClick={() => ref.current?.zoom(1.6)}
              >
                <Minus />
              </button>
              <button
                type="button"
                aria-label={t("Rotate model", "หมุนโมเดล")}
                onClick={() => ref.current?.spin()}
              >
                <RotateCw />
              </button>
              <button
                type="button"
                aria-label={t("Recenter", "กลับมุมเริ่มต้น")}
                onClick={() => visit(focus)}
              >
                <Compass />
              </button>
            </div>
            <div className="dt-caption">
              <h2>{name}</h2>
              <p>{t("Drag to orbit · Pinch or scroll to zoom", "ลากเพื่อหมุน · ถ่างนิ้วหรือเลื่อนเพื่อซูม")}</p>
            </div>
          </>
        )}
      </div>
      <div className="dt-notes">
        <span>
          {t(
            "Measured terrain · Illustrative landmarks and building heights",
            "ภูมิประเทศจากข้อมูลระดับความสูง · อาคารและขนาดจำลอง",
          )}
        </span>
        <div>
          <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
            OpenFreeMap
          </a>{" "}
          ·{" "}
          <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">
            © OpenMapTiles
          </a>{" "}
          ·{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap contributors
          </a>{" "}
          ·{" "}
          <a
            href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md"
            target="_blank"
            rel="noreferrer"
          >
            Mapzen / USGS
          </a>
        </div>
      </div>
    </section>
  );
}
