import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Mountain, X } from "lucide-react";
import { useI18n } from "../lib/i18n";

const ChiangMaiDustMap = lazy(() =>
  import("./ChiangMaiDustMap").then((m) => ({ default: m.ChiangMaiDustMap })),
);
const DoiSuthep3DLandmarks = lazy(() =>
  import("./DoiSuthep3DLandmarks").then((m) => ({
    default: m.DoiSuthep3DLandmarks,
  })),
);

export type MapSubMode = "dust" | "landmarks";

interface Props {
  userId: string;
  aqicnConfigured: boolean;
  activeReading?: {
    aqi: number;
    pm25?: number;
    stationName: string;
    geoLat?: number;
    geoLng?: number;
    requestedLocation?: string;
  } | null;
  initialSubMode?: MapSubMode;
}

export function ChiangMai3DMapPage({
  userId,
  aqicnConfigured,
  activeReading,
  initialSubMode = "dust",
}: Props) {
  const { t } = useI18n();
  const [subMode, setSubMode] = useState<MapSubMode>(initialSubMode);
  const hazeDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode]);

  const openHazeSheet = () => {
    hazeDialogRef.current?.showModal();
  };

  return (
    <div className="stack">
      {/* Sub-mode switcher matching HugCoeur .da-layers */}
      <div
        className="da-layers"
        role="tablist"
        aria-label={t("3D map layers", "เลือกรูปแบบแผนที่ 3D")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={subMode === "dust"}
          data-active={subMode === "dust" ? "true" : undefined}
          onClick={() => setSubMode("dust")}
        >
          {t("Air quality · 6 stations", "คุณภาพอากาศ · 6 สถานี")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subMode === "landmarks"}
          data-active={subMode === "landmarks" ? "true" : undefined}
          onClick={() => setSubMode("landmarks")}
        >
          {t("3D landmarks", "ชมเมือง 3D")}
        </button>
      </div>

      <Suspense
        fallback={
          <div className="cm-map-fallback">
            <p>
              {t("Loading 3D Chiang Mai view…", "กำลังโหลดมุมมอง 3D เชียงใหม่…")}
            </p>
          </div>
        }
      >
        {subMode === "dust" ? (
          <ChiangMaiDustMap
            userId={userId}
            aqicnConfigured={aqicnConfigured}
            activeReading={activeReading}
            onOpenHazeInfo={openHazeSheet}
          />
        ) : (
          <DoiSuthep3DLandmarks
            liveAqi={activeReading?.aqi ?? null}
            onSwitchToDustMap={() => setSubMode("dust")}
          />
        )}
      </Suspense>

      {/* Educational Sheet: Why does haze linger in Chiang Mai? */}
      <dialog ref={hazeDialogRef} className="da-sheet">
        <div className="da-sheet-top">
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Mountain size={20} color="#0f766e" />
            {t("Why does haze linger in Chiang Mai?", "ทำไมฝุ่นควันจึงค้างอยู่ในเชียงใหม่?")}
          </h2>
          <button
            type="button"
            onClick={() => hazeDialogRef.current?.close()}
            aria-label={t("Close", "ปิด")}
          >
            <X size={18} />
          </button>
        </div>

        <p>
          {t(
            "Chiang Mai sits inside a mountain-ringed valley floor flanked by Doi Suthep–Pui to the west and high northern ridges.",
            "เมืองเชียงใหม่ตั้งอยู่ในแอ่งกระทะที่ล้อมรอบด้วยเทือกเขา โดยเฉพาะดอยสุเทพ–ปุยทางทิศตะวันตก",
          )}
        </p>
        <p>
          {t(
            "During cool, calm dry-season mornings (especially Feb–Apr), a warm air lid forms above the cooler valley floor (temperature inversion), trapping PM2.5 close to street level while higher slopes like Phuping Palace (o24) often stay dramatically cleaner.",
            "ในช่วงเช้าอากาศสงบและเย็นในฤดูแล้ง (โดยเฉพาะ ก.พ.–เม.ย.) จะเกิดภาวะอากาศผกผันเหมือนฝาชีครอบแอ่งเมือง กักฝุ่น PM2.5 ไว้ใกล้พื้นดิน ในขณะที่ยอดดอยอย่างพระตำหนักภูพิงค์ฯ (o24) มักมีอากาศสะอาดกว่ามาก",
          )}
        </p>
        <p>
          {t(
            "Use the 3D Dust Map to compare valley stations (35t, 36t) against mountain and district stations before planning outdoor runs or commutes.",
            "ใช้แผนที่ฝุ่น 3D นี้เทียบสถานีในแอ่งเมือง (35t, 36t) กับสถานีบนดอยและรอบนอกก่อนวางแผนวิ่งหรือเดินทางกลางแจ้ง",
          )}
        </p>
      </dialog>
    </div>
  );
}
