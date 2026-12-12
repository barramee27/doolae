/* Public Chiang Mai app shell only. No user profile, backend or map tile caches. */
const root = new URL(self.registration.scope);
const cacheName = `doolae-public-shell-v1:${root.pathname}`;
const shell = new URL("index.html", root).href;
const extras = new Set([
  "doolae.svg",
  "hugcoeur.png",
  "doolae-192.png",
  "doolae-512.png",
  "manifest.webmanifest",
  "data/doolae-chiangmai-3d-data.json",
  "data/doolae-chiangmai-districts.geojson",
]);
const hashedAsset =
  /^assets\/(?:index|Walk|Shop|arrow-left|plus|shield-alert|ChiangMap|Doi|compass|scene|maplibre-gl-worker|dm-sans-[a-z-]+|noto-sans-thai-[a-z-]+)-[a-zA-Z0-9_-]{8,}\.(?:m?js|css|woff2)$/;
const tags = new Set(["doolae-family-aqi", "doolae-family-test"]);

function relative(url) {
  if (url.origin !== root.origin || url.search || !url.pathname.startsWith(root.pathname)) return null;
  return url.pathname.slice(root.pathname.length);
}

function publicPage(url) {
  const path = relative(url);
  return (path === "" || path === "index.html") && url.hash !== "#garmin";
}

function cacheable(response) {
  return (
    response.status === 200 &&
    response.type === "basic" &&
    !response.redirected &&
    !/private|no-store/i.test(response.headers.get("cache-control") || "") &&
    !/cookie|authorization|\*/i.test(response.headers.get("vary") || "")
  );
}

// Reissue public requests anonymously, without cookies or referrers from a health dashboard.
function download(url) {
  return fetch(url, {
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    mode: "same-origin",
    cache: "no-cache",
  });
}

async function asset(cache, url, refresh = false) {
  const cached = refresh ? null : await cache.match(url);
  if (cached) return cached;
  const result = await download(url);
  if (cacheable(result) && !/text\/html/i.test(result.headers.get("content-type") || "")) {
    await cache.put(url, result.clone()).catch(() => {});
  }
  return result;
}

async function saveShell(page) {
  if (!cacheable(page) || !/text\/html/i.test(page.headers.get("content-type") || "")) return;
  const html = await page.clone().text();
  const assets = new Set();
  for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    const url = new URL(match[1], root);
    const path = relative(url);
    if (path && hashedAsset.test(path)) assets.add(url.href);
  }
  // A development server, OAuth interstitial or sign-in page is never an offline shell.
  if (![...assets].some((url) => /\/index-[\w-]+\.js$/.test(url))) return;
  const cache = await caches.open(cacheName);
  const previous = await cache.match(shell);
  const changed = !previous || (await previous.text()) !== html;
  const lazy = new Set();
  await Promise.all(
    [...assets].map(async (url) => {
      const response = await asset(cache, url);
      if (!(await cache.match(url))) throw new Error("Public build incomplete");
      if (url.endsWith(".css")) {
        for (const item of (await response.text()).matchAll(/url\(["']?([^"')\s]+\.woff2)["']?\)/g)) {
          const font = new URL(item[1], url);
          const path = relative(font);
          if (path && hashedAsset.test(path)) lazy.add(font.href);
        }
      } else if (url.endsWith(".js")) {
        // Vite records lazy dependencies in the entry bundle. Only public family features qualify.
        const chunks =
          /["'](?:[.]?\/)?(?:assets\/)?((?:Walk|Shop|shield-alert|plus|arrow-left)-[a-zA-Z0-9_-]{8,}\.(?:js|css))["']/g;
        for (const item of (await response.text()).matchAll(chunks)) {
          lazy.add(new URL(`assets/${item[1]}`, root).href);
        }
      }
    }),
  );
  // Publish the new HTML only after its JS and CSS are available offline.
  await cache.put(shell, page);
  await Promise.allSettled([
    ...[...lazy].map((url) => asset(cache, url)),
    ...[...extras].map((path) => asset(cache, new URL(path, root).href, changed)),
  ]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    download(root.href)
      .then(saveShell)
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("authorization") || req.headers.has("range")) return;
  const url = new URL(req.url);
  const path = relative(url);
  if (path === null) return;
  if (req.mode === "navigate" && req.destination === "document" && publicPage(url)) {
    const network = download(url.href).then((response) => {
      if (response.status >= 500) throw new Error("Public shell unavailable");
      return response;
    });
    event.waitUntil(network.then((response) => saveShell(response.clone())).catch(() => {}));
    event.respondWith(
      network
        .then((response) => {
          // Let the browser complete a protected navigation outside the public cache.
          return response.status === 401 || response.status === 403 ? fetch(req) : response;
        })
        .catch(async () => {
          const cached = await (await caches.open(cacheName)).match(shell);
          return cached || fetch(req);
        }),
    );
    return;
  }
  if (!extras.has(path) && !hashedAsset.test(path)) return;
  if (req.referrer && !publicPage(new URL(req.referrer))) return;
  event.respondWith(
    (async () => {
      const page = event.clientId ? await self.clients.get(event.clientId) : null;
      if (page && !publicPage(new URL(page.url))) return fetch(req);
      const cache = await caches.open(cacheName);
      return asset(cache, url.href);
    })().catch(() => download(url.href)),
  );
});

self.addEventListener("notificationclick", (event) => {
  if (!tags.has(event.notification.tag)) return;
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const app = windows.find((client) => publicPage(new URL(client.url)));
      if (app) return app.focus();
      return self.clients.openWindow(root.href);
    })(),
  );
});

// Background enrollment exists only while separately enabled in the installed app.
const familyTag = "doolae-family-air";
function familyRecord(update) {
  return new Promise((resolve, reject) => {
    const db = indexedDB.open("doolae-family-v1", 1);
    db.onupgradeneeded = () => db.result.createObjectStore("settings");
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const tx = db.result.transaction("settings", update ? "readwrite" : "readonly");
      const store = tx.objectStore("settings");
      const get = store.get("air");
      let result;
      get.onsuccess = () => {
        result = update ? update(get.result) : get.result;
        if (result && update) store.put(result, "air");
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      db.result.close();
    };
  });
}

async function canCheckFamily() {
  if (
    !self.navigator.onLine ||
    self.Notification?.permission !== "granted" ||
    !self.registration.periodicSync ||
    !self.navigator.permissions
  )
    return false;
  const grant = await self.navigator.permissions.query({ name: "periodic-background-sync" });
  if (grant.state !== "granted" || !(await self.registration.periodicSync.getTags()).includes(familyTag))
    return false;
  const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  return clients.length === 0;
}

function enrolled(record) {
  return (
    record?.enabled === true &&
    record.mode === "live" &&
    ["35t", "36t", "o24", "o31", "o59", "o75"].includes(record.station)
  );
}

function familySample(row) {
  if (
    !Number.isSafeInteger(row?.aqi) ||
    row.aqi < 0 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time)
  )
    return null;
  const time = Date.parse(`${row.date}T${row.time}:00+07:00`);
  const age = Date.now() - time;
  if (
    !Number.isFinite(age) ||
    age < 0 ||
    age > 7200000 ||
    new Date(time + 7 * 3600000).toISOString().slice(0, 10) !== row.date
  )
    return null;
  return { aqi: row.aqi, stamp: `${row.date} ${row.time}` };
}

async function checkFamily() {
  if (!(await canCheckFamily())) return;
  const before = await familyRecord();
  if (!enrolled(before)) return;
  const response = await fetch(new URL("/api/air", root), {
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(12000),
  });
  if (
    !response.ok ||
    response.redirected ||
    !response.headers.get("content-type")?.includes("application/json")
  )
    return;
  const rows = await response.json();
  if (!Array.isArray(rows)) return;
  const row = rows.find((item) => item?.id === before.station);
  const reading = familySample(row);
  if (!reading || !(await canCheckFamily())) return;
  let crossed = false;
  const updated = await familyRecord((latest) => {
    if (
      !enrolled(latest) ||
      latest.station !== before.station ||
      !latest.observed ||
      latest.observed.stamp >= reading.stamp
    )
      return null;
    crossed =
      Number.isSafeInteger(latest.observed.aqi) &&
      latest.observed.aqi >= 0 &&
      latest.observed.aqi < 101 &&
      reading.aqi >= 101;
    return { ...latest, observed: reading };
  });
  if (!crossed || !updated) return;
  const current = await familyRecord();
  if (
    !enrolled(current) ||
    current.station !== before.station ||
    current.observed?.stamp !== reading.stamp ||
    !(await canCheckFamily()) ||
    !familySample(row)
  )
    return;
  const title = current.thai ? "Doolae · แจ้งเตือนคุณภาพอากาศ" : "Doolae · Air quality alert";
  await self.registration.showNotification(title, {
    tag: "doolae-family-aqi",
    icon: new URL("doolae-192.png", root).href,
    body: current.thai
      ? `AQI ไทย ${reading.aqi} · ตรวจข้อมูล Air4Thai แล้วติดต่อครอบครัว`
      : `Thai AQI ${reading.aqi} · Check Air4Thai and contact your family.`,
  });
}

self.addEventListener("periodicsync", (event) => {
  if (event.tag === familyTag) event.waitUntil(checkFamily().catch(() => {}));
});
