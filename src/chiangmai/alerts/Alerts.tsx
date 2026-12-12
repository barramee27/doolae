import { useEffect, useRef, useState } from "react";
import { Bell, BellOff, Check, MapPin, X } from "lucide-react";
import { Sheet } from "../Details";
import { stations, type Mode, type Readings } from "../data";
import { modeLabel } from "../labels";
import { clearFamilyAlerts, notify, registerPublicWorker } from "./device";
import { fresh, loadWatch, observe, saveWatch, subscribe, type Sample } from "./monitor";
import "./alerts.css";

export { clearFamilyAlerts };

interface Props {
  thai: boolean;
  station: string;
  mode: Mode;
  values: Readings;
  now: number;
  open: boolean;
  close: () => void;
}

function permission(): NotificationPermission | null {
  return window.isSecureContext &&
    "Notification" in window &&
    typeof Notification.requestPermission === "function"
    ? Notification.permission
    : null;
}

export default function Alerts({ thai, station, mode, values, now, open, close }: Props) {
  const [worker, setWorker] = useState<ServiceWorkerRegistration | null>();
  const [grant, setGrant] = useState(permission);
  const [watch, setWatch] = useState(loadWatch);
  const [waiting, setWaiting] = useState(false);
  const [banner, setBanner] = useState<Sample | null>(null);
  const [feedback, setFeedback] = useState<"tab" | "browser" | "failed" | null>(null);
  const request = useRef(0);
  const pinned = watch?.station ?? station;
  const current = navigator.onLine ? fresh(mode, values, pinned, now) : null;
  const enabled = Boolean(watch);
  const browser = Boolean(watch?.browser && worker && grant === "granted");

  useEffect(() => {
    let active = true;
    const fallback = window.setTimeout(() => setWorker(null), 6000);
    void registerPublicWorker().then((registration) => {
      window.clearTimeout(fallback);
      if (active) setWorker(registration?.showNotification ? registration : null);
    });
    const refresh = () => setGrant(permission());
    const stop = subscribe(() => {
      setWatch(loadWatch());
      setBanner(null);
      setFeedback(null);
      request.current++;
      setWaiting(false);
    });
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearTimeout(fallback);
      request.current++;
      stop();
      window.removeEventListener("focus", refresh);
    };
  }, []);

  useEffect(() => {
    if (!enabled || mode !== "live" || document.visibilityState !== "visible") return;
    const reading = fresh(mode, values, pinned, now);
    if (!reading) return;
    let active = true;
    const check = () => {
      if (
        !active ||
        !navigator.onLine ||
        document.visibilityState !== "visible" ||
        !fresh(mode, values, pinned, Date.now())
      )
        return;
      const previous = loadWatch();
      if (!previous || previous.station !== pinned) return;
      // Give a previously authorized device time to reconnect to its worker after a reload.
      if (previous.browser && worker === undefined && permission() === "granted") return;
      const next = observe(previous, reading);
      if (!next) return;
      saveWatch(next);
      if (next.last !== reading) return;
      setBanner(reading);
      if (next.browser && worker && permission() === "granted") {
        void notify(worker, thai, reading.aqi, false).catch(() => setFeedback("failed"));
      }
    };
    // Multiple open tabs share one transition per station and reading.
    if (navigator.locks) void navigator.locks.request("doolae-family-alert", check).catch(check);
    else check();
    return () => {
      active = false;
    };
  }, [enabled, mode, values, pinned, now, thai, worker]);

  const t = (en: string, th: string) => (thai ? th : en);
  function name(id: string) {
    const info = stations.find((item) => item.id === id);
    return info ? (thai ? info.name_th : info.name_en_doolae) : id;
  }

  function pin(id: string, system: boolean) {
    if (!stations.some((item) => item.id === id)) return;
    saveWatch({
      station: id,
      browser: system,
      observed: fresh(mode, values, id, now),
      last: id === watch?.station ? watch.last : null,
    });
  }

  async function enable() {
    const id = ++request.current;
    setWaiting(true);
    let result = permission();
    try {
      if (worker && result === "default") result = await Notification.requestPermission();
    } catch {
      result = null;
    }
    if (id !== request.current) return;
    setGrant(result);
    pin(pinned, Boolean(worker && result === "granted"));
    setWaiting(false);
  }

  async function test() {
    const reading = fresh(mode, values, pinned, Date.now());
    if (!watch || !reading || !current || !navigator.onLine || document.visibilityState !== "visible") return;
    if (!worker || !browser || permission() !== "granted") {
      setFeedback("tab");
      return;
    }
    try {
      await notify(worker, thai, reading.aqi, true);
      setFeedback("browser");
    } catch {
      setFeedback("failed");
    }
  }

  const aqi = t("Thai AQI", "AQI ไทย");
  const title = t("Family alerts", "แจ้งเตือนครอบครัว");
  const action = t("Check in with your family.", "ติดต่อคนในครอบครัวเพื่อดูแลกัน");

  if (!open) {
    if (!banner || !current || !watch || current.aqi < 101 || watch.last?.stamp !== banner.stamp) return null;
    return (
      <div className="family-banner" role="alert">
        <Bell size={20} aria-hidden="true" />
        <div>
          <strong>
            {title} · {aqi} {banner.aqi}
          </strong>
          <br />
          {name(pinned)} · {action}
        </div>
        <button type="button" aria-label={t("Dismiss alert", "ปิดการแจ้งเตือน")} onClick={() => setBanner(null)}>
          <X aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <Sheet thai={thai} title={title} close={close}>
      <div className="family-alerts">
        <div className="fa-station">
          <div>
            <MapPin size={17} aria-hidden="true" />
            {watch ? t("Family station", "สถานีของครอบครัว") : t("Selected station", "สถานีที่เลือก")}
          </div>
          <strong>{name(pinned)}</strong>
          <span>
            {modeLabel(mode, thai)}
            {current && ` · ${aqi} ${current.aqi} · ${current.stamp.slice(-5)} ICT`}
          </span>
        </div>
        <p>
          {t(
            "When Thai AQI rises from below 101 to 101 or higher, you’ll get an alert here. Your relative does not need a phone or the app.",
            "เมื่อ AQI ไทยเพิ่มจากต่ำกว่า 101 เป็น 101 ขึ้นไป คุณจะได้รับแจ้งเตือนบนเครื่องนี้ คนที่คุณดูแลไม่จำเป็นต้องมีโทรศัพท์หรือเปิดแอป",
          )}
        </p>
        <p className="fa-limit">
          {t(
            "Keep this tab active and online. Alerts stop when the tab closes or your device puts it to sleep.",
            "เปิดหน้านี้ค้างไว้และเชื่อมต่ออินเทอร์เน็ต การแจ้งเตือนจะหยุดเมื่อปิดแท็บหรือเครื่องพักการทำงาน",
          )}
        </p>
        {mode === "sim" ? (
          <div className="fa-example">
            <strong>{t("Preview only · No notification sent", "ตัวอย่างเท่านั้น · ไม่มีการส่งแจ้งเตือน")}</strong>
            <span>
              {name(pinned)} · {aqi} {values.get(pinned)?.aqi ?? "—"}
            </span>
            <span>{action}</span>
          </div>
        ) : (
          !current && (
            <p className="fa-paused">
              {t(
                "Alerts and tests are paused until Air4Thai reports a reading from the last two hours.",
                "หยุดแจ้งเตือนและทดสอบชั่วคราว จนกว่าจะมีข้อมูลสดจาก Air4Thai ที่วัดภายใน 2 ชั่วโมง",
              )}
            </p>
          )
        )}
        <div className="fa-controls">
          {enabled && (
            <strong>
              <Check size={18} aria-hidden="true" />
              {browser
                ? t("Device alerts on", "เปิดแจ้งเตือนบนอุปกรณ์แล้ว")
                : t("In-app alerts on", "เปิดแจ้งเตือนในแอปแล้ว")}
            </strong>
          )}
          {(!watch || (!browser && worker && grant && grant !== "denied")) && (
            <button type="button" disabled={waiting} className="da-primary" onClick={enable}>
              <Bell size={18} aria-hidden="true" />
              {worker && grant && grant !== "denied"
                ? t("Enable device alerts", "เปิดแจ้งเตือนบนอุปกรณ์")
                : t("Enable in-app alerts", "เปิดแจ้งเตือนในแอป")}
            </button>
          )}
          {enabled && (
            <div className="da-options">
              <button type="button" disabled={!current} onClick={test}>
                {t("Test alert", "ทดสอบแจ้งเตือน")}
              </button>
              <button type="button" onClick={clearFamilyAlerts}>
                <BellOff size={16} aria-hidden="true" />
                {t("Turn off & clear", "ปิดและล้างข้อมูล")}
              </button>
            </div>
          )}
          {watch && station !== pinned && (
            <button type="button" className="fa-change" onClick={() => pin(station, watch.browser)}>
              {t("Switch to", "เปลี่ยนเป็น")} {name(station)}
            </button>
          )}
        </div>
        {browser && (
          <p className="fa-note">
            {t(
              "To revoke browser permission as well, use this site’s settings.",
              "หากต้องการถอนสิทธิ์ของเบราว์เซอร์ด้วย ให้ปิดการแจ้งเตือนในการตั้งค่าเว็บไซต์นี้",
            )}
          </p>
        )}
        {(!worker || !grant || grant === "denied") && (
          <p className="fa-note">
            {grant === "denied"
              ? t(
                  "Notifications are blocked in browser settings. In-app alerts are available.",
                  "เบราว์เซอร์ปิดสิทธิ์แจ้งเตือนอยู่ ยังรับการแจ้งเตือนในแอปได้",
                )
              : t(
                  "This browser currently supports in-app alerts only.",
                  "เบราว์เซอร์นี้แจ้งเตือนในแอปได้เท่านั้นในขณะนี้",
                )}
          </p>
        )}
        <div role="status" aria-live="polite">
          {feedback && current && (
            <p className="fa-result">
              {feedback === "browser"
                ? t("Test notification sent to this device.", "ส่งแจ้งเตือนทดสอบบนเครื่องนี้แล้ว")
                : feedback === "tab"
                  ? t("Test successful. Alerts appear in this tab.", "ทดสอบสำเร็จ ระบบจะแจ้งเตือนในแท็บนี้")
                  : t(
                      "Device notification failed. Check this tab for alerts.",
                      "แจ้งเตือนบนอุปกรณ์ไม่สำเร็จ ตรวจการแจ้งเตือนในแท็บนี้",
                    )}
            </p>
          )}
          {watch?.last && (
            <div className="fa-history">
              <strong>{t("Latest live alert", "แจ้งเตือนล่าสุดจากข้อมูลสด")}</strong>
              <span>
                {aqi} {watch.last.aqi} · {watch.last.stamp} ICT
              </span>
            </div>
          )}
        </div>
        <p className="fa-note">
          {t(
            "Only this station and public readings are saved on this device for alerts. No messages go to relatives.",
            "บันทึกเฉพาะสถานีและค่าตรวจวัดสาธารณะบนเครื่องนี้เพื่อแจ้งเตือน ไม่มีการส่งข้อความถึงญาติ",
          )}
        </p>
      </div>
    </Sheet>
  );
}
