import { stopBackground } from "./background";
import { saveWatch } from "./monitor";

let pending: Promise<ServiceWorkerRegistration | null> | null = null;
const tags = ["doolae-family-aqi", "doolae-family-test"];

export function registerPublicWorker() {
  if (pending) return pending;
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
  if (
    (!import.meta.env.PROD && !local) ||
    !window.isSecureContext ||
    !("serviceWorker" in navigator) ||
    location.search ||
    location.hash === "#garmin"
  ) {
    return Promise.resolve(null);
  }
  const root = new URL(import.meta.env.BASE_URL, location.origin);
  if (root.origin !== location.origin) return Promise.resolve(null);
  pending = navigator.serviceWorker
    .register(new URL("doolae-sw.js", root), { scope: root.pathname, updateViaCache: "none" })
    .then(() => navigator.serviceWorker.ready)
    .then((worker) => (worker.active?.scriptURL === new URL("doolae-sw.js", root).href ? worker : null))
    .catch(() => null);
  return pending;
}

export function clearFamilyAlerts() {
  saveWatch(null);
  void stopBackground();
  void pending
    ?.then(async (worker) => {
      if (!worker?.getNotifications) return;
      const alerts = await worker.getNotifications();
      for (const alert of alerts) {
        if (tags.includes(alert.tag)) alert.close();
      }
    })
    .catch(() => {});
}

export function notify(worker: ServiceWorkerRegistration, thai: boolean, aqi: number, test: boolean) {
  const title = test
    ? thai
      ? "Doolae · ทดสอบการแจ้งเตือน"
      : "Doolae · Notification test"
    : thai
      ? "Doolae · แจ้งเตือนคุณภาพอากาศ"
      : "Doolae · Air quality alert";
  const body = test
    ? thai
      ? "นี่เป็นการทดสอบเท่านั้น"
      : "This is a test only."
    : thai
      ? `AQI ไทย ${aqi} · ตรวจข้อมูล Air4Thai แล้วติดต่อครอบครัว`
      : `Thai AQI ${aqi} · Check Air4Thai and contact your family.`;
  return worker.showNotification(title, {
    body,
    lang: thai ? "th" : "en",
    tag: tags[test ? 1 : 0],
    icon: new URL("doolae-192.png", worker.scope).href,
    silent: test,
  });
}
