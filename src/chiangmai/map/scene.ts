import { type GeoJSONSource, Map as GeoMap, type StyleSpecification, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { type Readings, stations } from "../data.ts";
import { type Boundaries, columnHeight, districtsGeo, historical, stationsGeo } from "./geography.ts";

const CITY: [number, number] = [98.96, 18.8];
const terrain = {
  type: "raster-dem" as const,
  tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
  tileSize: 256,
  maxzoom: 15,
  encoding: "terrarium" as const,
};
const pitch = 55;

interface Listeners {
  ready: () => void;
  failed: () => void;
  selectStation: (id: string) => void;
  selectDistrict: (code: string) => void;
  pitch: (on: boolean) => void;
}

export interface Scene {
  destroy(): void;
  update(values: Readings): void;
  zoom(delta: number): void;
  turn(): void;
  tilt(): void;
  home(): void;
  overview(): void;
  focus(id: string): void;
}

export async function baseStyle(signal: AbortSignal): Promise<StyleSpecification> {
  const response = await fetch("https://tiles.openfreemap.org/styles/positron", {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
  });
  if (!response.ok) throw new Error("Map style unavailable");
  const style: StyleSpecification = await response.json();
  // Keep local detail at street zoom and reserve the valley view for station labels.
  style.layers = style.layers.filter((layer) => !layer.id.includes("shield"));
  for (const layer of style.layers) {
    if (layer.id === "label_other" || layer.id === "label_village") layer.minzoom = 12;
  }
  return style;
}

export function createScene(
  container: HTMLDivElement,
  overlay: HTMLDivElement,
  data: Boundaries,
  initial: Readings,
  style: StyleSpecification,
  events: Listeners,
): Scene {
  setWorkerUrl(workerUrl);
  const narrow = () => container.clientWidth < 500;
  const cityZoom = () => (narrow() ? 10.25 : 10.85);
  const map = new GeoMap({
    container,
    style,
    center: CITY,
    zoom: cityZoom(),
    pitch,
    bearing: -20,
    minZoom: 5,
    maxZoom: 14,
    maxPitch: 70,
    maxBounds: [
      [95.2, 15],
      [102.6, 22],
    ],
    renderWorldCopies: false,
    fadeDuration: 120,
    pixelRatio: Math.min(window.devicePixelRatio || 1, 1.6),
    maxTileCacheSize: 90,
    attributionControl: false,
  });
  let values = initial;
  let installed = false;
  let disposed = false;
  const resize = new ResizeObserver(() => {
    if (!disposed) map.resize();
  });
  resize.observe(container);

  const pins = stations.map((station) => ({
    ...station,
    el: overlay.querySelector<HTMLElement>(`[data-cm-pin="${station.id}"]`),
  }));
  const fires = historical.map((district) => ({
    ...district,
    offset: 0,
    el: overlay.querySelector<HTMLElement>(`[data-cm-fire="${district.code}"]`),
  }));
  let compass: SVGElement | null | undefined;

  // Anchor each pin independently of React state. Only six transforms change on drag.
  function locate() {
    const w = container.clientWidth,
      h = container.clientHeight;
    const expanded = overlay.dataset.large === "true";
    const half = expanded ? 52 : 44;
    const warning = [...values.values()].some((v) => v.aqi != null && v.aqi > 100 && v.aqi <= 200);
    const spacing = warning ? (expanded ? 76 : 68) : expanded ? 62 : 54;
    const placed: { x: number; y: number }[] = [];
    const compact = map.getZoom() < 9.5 || w < 410;
    const scale = (512 * 2 ** map.getZoom()) / 40075016.69;
    const tilt = Math.sin((map.getPitch() * Math.PI) / 180);
    for (const { id, lat, lng, el } of pins) {
      if (!el) continue;
      const point = map.project([lng, lat]);
      const x = point.x;
      const dy = (scale * columnHeight(values.get(id)?.pm) * tilt) / Math.cos((lat * Math.PI) / 180);
      const y = point.y - Math.min(dy, 0.35 * h);
      const outside = x < -10 || x > w + 10 || point.y < -5 || y > h + 10;
      el.hidden = outside;
      if (outside) continue;
      let px = x,
        py = y - spacing * 0.62;
      if (compact) {
        if (id === "35t") {
          px += half * 0.85;
          py -= spacing * 0.4;
        }
        if (id === "36t") {
          px += half * 1.3;
          py += spacing * 0.65;
        }
        if (id === "o24") {
          px -= half * 1.45;
          py += spacing * 0.33;
        }
        if (id === "o75") {
          px -= half;
          py += spacing * 0.9;
        }
        if (id === "o59") {
          px += half * 0.5;
          py += spacing * 1.1;
        }
      }
      // Separate the three city sensors at province scale and reserve space for the controls.
      const clampX = (a: number, b: number) =>
        Math.max(half + 5, Math.min(w - half - (b < 165 + spacing / 2 ? 68 : 5), a));
      const clampY = (a: number) => Math.max(spacing / 2 + 4, Math.min(h - spacing / 2 - 4, a));
      const occupied = (a: number, b: number) =>
        placed.some((p) => Math.abs(a - p.x) < 2 * half + 5 && Math.abs(b - p.y) < spacing - 1);
      py = clampY(py);
      px = clampX(px, py);
      if (occupied(px, py)) {
        outer: for (let r = 1; r <= 5; r++) {
          for (const [dx, dy] of [
            [0, 1],
            [0, -1],
            [-1, 0],
            [1, 0],
            [1, 1],
            [-1, 1],
            [1, -1],
            [-1, -1],
          ]) {
            const vertical = clampY(py + r * dy * spacing);
            const horizontal = clampX(px + r * dx * (half * 2 + 7), vertical);
            if (!occupied(horizontal, vertical)) {
              px = horizontal;
              py = vertical;
              break outer;
            }
          }
        }
      }
      placed.push({ x: px, y: py });
      el.style.transform = `translate3d(${px}px,${py}px,0)`;
      const line = el.firstElementChild;
      if (line instanceof HTMLElement) {
        line.style.width = `${Math.hypot(x - px, y - py)}px`;
        line.style.transform = `rotate(${Math.atan2(y - py, x - px)}rad)`;
      }
    }
    // Keep each count at the district's latitude. Refit only after the camera settles
    // so the four labels do not switch sides repeatedly while dragging or zooming.
    for (const fire of fires) {
      const { el, centroid_lat, centroid_lng } = fire;
      if (!el || el.hidden) continue;
      const p = map.project([centroid_lng, centroid_lat]);
      if (!map.isMoving()) {
        const gap = half + 30;
        const min = 30,
          max = w - (p.y < 180 ? 90 : 30);
        const row = placed.filter((pin) => Math.abs(pin.y - p.y) < spacing / 2 + 18);
        let x = p.x;
        if (row.some((pin) => Math.abs(pin.x - p.x) < gap)) {
          const choices = row.flatMap((pin) => [pin.x - gap, pin.x + gap]);
          let best = Infinity;
          for (const a of choices) {
            const distance = Math.abs(a - p.x);
            if (
              a < min ||
              a > max ||
              distance >= best ||
              row.some((pin) => Math.abs(pin.x - a) < gap - 0.1)
            )
              continue;
            x = a;
            best = distance;
          }
        }
        const offset = x - p.x;
        if (offset !== fire.offset) {
          fire.offset = offset;
          const leader = el.firstElementChild;
          if (leader instanceof HTMLElement) leader.style.transform = `scaleX(${-offset})`;
        }
      }
      el.style.transform = `translate3d(${p.x + fire.offset}px,${p.y}px,0) translate(-50%, -50%)`;
    }
    compass ??= overlay.parentElement?.querySelector<SVGElement>(".cm-map-compass");
    if (compass) compass.style.transform = `rotate(${-map.getBearing()}deg)`;
  }

  const timer = window.setTimeout(() => {
    if (!installed) events.failed();
  }, 14000);
  map.on("error", (event) => {
    // An unavailable sprite or optional language glyph should not remove a usable map.
    if (
      !disposed &&
      !installed &&
      "sourceId" in event &&
      event.sourceId === "openmaptiles" &&
      map.getSource("openmaptiles") &&
      !map.isSourceLoaded("openmaptiles")
    )
      events.failed();
  });
  map.on("webglcontextlost", events.failed);

  map.on("load", () => {
    if (disposed) return;
    try {
      map.addSource("cm-elevation", terrain);
      map.addSource("cm-relief", terrain);
      map.setTerrain({ source: "cm-elevation", exaggeration: 1.4 });
      const before = map.getStyle().layers.find((layer) => layer.type === "symbol")?.id;
      map.addLayer(
        {
          id: "cm-hills",
          source: "cm-relief",
          type: "hillshade",
          paint: {
            "hillshade-shadow-color": "#44635b",
            "hillshade-highlight-color": "#fffef0",
            "hillshade-accent-color": "#8aa599",
            "hillshade-exaggeration": 0.52,
          },
        },
        before,
      );
      map.addSource("cm-districts", {
        type: "geojson",
        data: districtsGeo(data, values),
        maxzoom: 11,
      });
      map.addLayer(
        {
          id: "cm-areas",
          type: "fill",
          source: "cm-districts",
          paint: { "fill-color": ["get", "hue"], "fill-opacity": 0.2 },
        },
        before,
      );
      map.addLayer(
        {
          id: "cm-district-height",
          type: "fill-extrusion",
          source: "cm-districts",
          filter: ["==", ["get", "monitored"], true],
          paint: {
            "fill-extrusion-color": ["get", "hue"],
            "fill-extrusion-opacity": 0.32,
            "fill-extrusion-height": ["get", "height"],
          },
        },
        before,
      );
      map.addLayer(
        {
          id: "cm-borders",
          type: "line",
          source: "cm-districts",
          paint: {
            "line-color": "#506d7c",
            "line-width": 1.15,
            "line-opacity": 0.66,
            "line-dasharray": [4, 3],
          },
        },
        before,
      );
      map.addSource("cm-stations", {
        type: "geojson",
        data: stationsGeo(values),
        maxzoom: 12,
      });
      map.addLayer({
        id: "cm-columns",
        type: "fill-extrusion",
        source: "cm-stations",
        paint: {
          "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-color": ["get", "hue"],
          "fill-extrusion-opacity": 0.94,
        },
      });
      installed = true;
      window.clearTimeout(timer);
      map.on("render", locate);
      map.on("pitchend", () => events.pitch(map.getPitch() > 1));
      map.on("click", ({ point }) => {
        const features = map.queryRenderedFeatures(point, {
          layers: ["cm-columns", "cm-areas", "cm-district-height"],
        });
        const column = features.find((item) => item.layer.id === "cm-columns");
        if (column) events.selectStation(column.properties.id);
        else events.selectDistrict(features[0]?.properties.code ?? "");
      });
      locate();
      events.ready();
    } catch {
      events.failed();
    }
  });
  return {
    destroy() {
      disposed = true;
      resize.disconnect();
      window.clearTimeout(timer);
      map.off("webglcontextlost", events.failed);
      map.remove();
    },
    update(newValues) {
      if (newValues === values) {
        if (installed) locate();
        return;
      }
      values = newValues;
      if (!installed) return;
      map.getSource<GeoJSONSource>("cm-stations")?.setData(stationsGeo(values));
      map.getSource<GeoJSONSource>("cm-districts")?.setData(districtsGeo(data, values));
    },
    zoom(delta) {
      map.zoomTo(map.getZoom() + delta, { duration: 280 });
    },
    turn() {
      map.rotateTo(map.getBearing() + 45, { duration: 400 });
    },
    tilt() {
      map.easeTo({ pitch: map.getPitch() > 1 ? 0 : pitch, duration: 470 });
    },
    home() {
      map.easeTo({
        center: CITY,
        zoom: cityZoom(),
        pitch,
        bearing: -20,
        duration: 740,
      });
    },
    overview() {
      map.fitBounds(
        [
          [98.045, 17.242],
          [99.571, 20.147],
        ],
        {
          padding: {
            top: 60,
            bottom: 47,
            left: narrow() ? 33 : 70,
            right: narrow() ? 58 : 70,
          },
          pitch: 15,
          bearing: 0,
          linear: true,
          duration: 760,
        },
      );
    },
    focus(id) {
      const station = stations.find((s) => s.id === id);
      if (station)
        map.easeTo({
          center: [station.lng, station.lat],
          zoom: cityZoom(),
          duration: 640,
        });
    },
  };
}
