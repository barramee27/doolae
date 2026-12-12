import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAction } from "convex/react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";

maplibregl.setWorkerUrl(maplibreWorkerUrl);
import {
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
import { api } from "../../convex/_generated/api";
import {
  CHIANG_MAI_DISTRICTS,
  CHIANG_MAI_STATIONS,
  HISTORICAL_HOTSPOT_DISTRICTS,
  NO_DATA_HUE,
  THAI_AQI_BANDS,
  estimatePm25FromUsAqi,
  getDistrictAqi,
  getThaiAqiBand,
  type ChiangMaiStation,
  type StationReadingValue,
} from "../lib/chiangMaiData";
import { useI18n } from "../lib/i18n";

interface DistrictGeoFeature {
  type: "Feature";
  geometry: {
    type: "MultiPolygon";
    coordinates: number[][][][];
  };
  properties: {
    amp_code: string;
    amp_th?: string;
    amp_en?: string;
  };
}

interface DistrictFeatureCollection {
  type: "FeatureCollection";
  features: DistrictGeoFeature[];
}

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
  onOpenHazeInfo: () => void;
}

const CITY_CENTER: [number, number] = [98.96, 18.8];
const PROVINCE_BOUNDS: [[number, number], [number, number]] = [
  [98.045, 17.242],
  [99.571, 20.147],
];

const FLAT_PIN_POSITIONS: Record<string, [number, number]> = {
  o31: [243, 51],
  "35t": [255, 137],
  "36t": [257, 211],
  o24: [64, 138],
  o59: [245, 296],
  o75: [60, 253],
};

function makeCirclePolygon(lng: number, lat: number, radiusRad = 0.00017): number[][] {
  const pts: number[][] = [];
  const rad = Math.PI / 180;
  const latR = lat * rad;
  for (let i = 0; i < 28; i++) {
    const angle = (-i / 28) * Math.PI * 2;
    const dLat = Math.asin(
      Math.sin(latR) * Math.cos(radiusRad) +
        Math.cos(latR) * Math.sin(radiusRad) * Math.cos(angle),
    );
    const dLng = Math.atan2(
      Math.sin(angle) * Math.sin(radiusRad) * Math.cos(latR),
      Math.cos(radiusRad) - Math.sin(latR) * Math.sin(dLat),
    );
    pts.push([lng + dLng / rad, dLat / rad]);
  }
  pts.push(pts[0]);
  return pts;
}

const STATION_POLYGONS = CHIANG_MAI_STATIONS.map((s) =>
  makeCirclePolygon(s.lng, s.lat),
);

function buildDistrictsGeoJson(
  raw: DistrictFeatureCollection,
  values: Map<string, StationReadingValue>,
) {
  return {
    type: "FeatureCollection" as const,
    features: raw.features.map((feat) => {
      const code = feat.properties.amp_code;
      const aqi = getDistrictAqi(code, values);
      const band = getThaiAqiBand(aqi, false);
      return {
        type: "Feature" as const,
        geometry: feat.geometry,
        properties: {
          code,
          monitored: aqi !== null,
          hue: band.hue,
          height: (aqi ?? 0) * 15,
        },
      };
    }),
  };
}

function buildColumnsGeoJson(values: Map<string, StationReadingValue>) {
  return {
    type: "FeatureCollection" as const,
    features: CHIANG_MAI_STATIONS.map((st, idx) => {
      const val = values.get(st.id);
      const aqi = val?.aqi ?? null;
      const pm25 = val?.pm25 ?? 0;
      return {
        type: "Feature" as const,
        geometry: {
          type: "Polygon" as const,
          coordinates: [STATION_POLYGONS[idx]],
        },
        properties: {
          id: st.id,
          hue: getThaiAqiBand(aqi, false).hue,
          height: Math.max(250, pm25 * 110),
        },
      };
    }),
  };
}

function projectMercatorFlat(lng: number, lat: number): [number, number] {
  const rad = Math.PI / 180;
  const mercY = (deg: number) => Math.asinh(Math.tan(deg * rad)) / rad;
  return [(lng - 98.808) * 106 + 160, (mercY(20.147) - mercY(lat)) * 106 + 28];
}

function buildFlatPaths(raw: DistrictFeatureCollection) {
  return raw.features.map((feat) => ({
    code: feat.properties.amp_code,
    path: feat.geometry.coordinates
      .flatMap((poly) =>
        poly.map(
          (ring) =>
            "M" +
            ring
              .map(([lng, lat]) =>
                projectMercatorFlat(lng, lat)
                  .map((v) => v.toFixed(2))
                  .join(","),
              )
              .join("L") +
            "Z",
        ),
      )
      .join(" "),
  }));
}

function hasWebGL2(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

let cachedDistrictsGeoJson: Promise<DistrictFeatureCollection> | null = null;

function loadDistrictsGeoJson(): Promise<DistrictFeatureCollection> {
  if (!cachedDistrictsGeoJson) {
    cachedDistrictsGeoJson = fetch(
      "/data/doolae-chiangmai-districts.geojson",
    ).then((res) => {
      if (!res.ok) {
        cachedDistrictsGeoJson = null;
        throw new Error("Failed to load districts GeoJSON");
      }
      return res.json() as Promise<DistrictFeatureCollection>;
    });
  }
  return cachedDistrictsGeoJson;
}

export function ChiangMaiDustMap({
  userId,
  aqicnConfigured,
  activeReading,
  onOpenHazeInfo,
}: Props) {
  const { isThai, largeText, t } = useI18n();
  const searchStations = useAction(api.airQuality.searchStations);
  const refreshAirQuality = useAction(api.airQuality.refreshAirQuality);

  const [districtsRaw, setDistrictsRaw] =
    useState<DistrictFeatureCollection | null>(null);
  const [mapState, setMapState] = useState<"loading" | "ready" | "fallback">(
    "loading",
  );
  const [retryTick, setRetryTick] = useState(0);
  const [is3D, setIs3D] = useState(true);
  const [bearing, setBearing] = useState(-20);
  const [selectedStationId, setSelectedStationId] = useState<string>("35t");
  const [selectedDistrictCode, setSelectedDistrictCode] = useState<
    string | null
  >(null);
  const [showHotspots, setShowHotspots] = useState(false);
  const [liveOverrides, setLiveOverrides] = useState<
    Record<string, StationReadingValue>
  >({});
  const [syncingLive, setSyncingLive] = useState(false);
  const [loadingStationId, setLoadingStationId] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const markersRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  // Merge baseline 6-station values with live AQICN search results & active reading
  const stationValues = useMemo(() => {
    const map = new Map<string, StationReadingValue>();
    for (const st of CHIANG_MAI_STATIONS) {
      map.set(st.id, {
        aqi: st.fallbackAqi,
        pm25: st.fallbackPm25,
        source: "baseline",
      });
    }
    for (const [id, val] of Object.entries(liveOverrides)) {
      map.set(id, val);
    }
    if (activeReading) {
      const nameLower = activeReading.stationName.toLowerCase();
      const matched = CHIANG_MAI_STATIONS.find((st) => {
        if (activeReading.requestedLocation === st.aqicnSlug) return true;
        if (
          st.id === "35t" &&
          (nameLower.includes("city hall") || nameLower.includes("chang phueak"))
        )
          return true;
        if (st.id === "36t" && nameLower.includes("yupparaj")) return true;
        if (st.id === "o24" && nameLower.includes("phuping")) return true;
        if (st.id === "o31" && (nameLower.includes("mueang na") || nameLower.includes("chiang dao")))
          return true;
        if (st.id === "o59" && nameLower.includes("hot")) return true;
        if (st.id === "o75" && nameLower.includes("mae chaem")) return true;
        if (
          activeReading.geoLat !== undefined &&
          activeReading.geoLng !== undefined
        ) {
          const dist = Math.hypot(
            activeReading.geoLat - st.lat,
            activeReading.geoLng - st.lng,
          );
          return dist < 0.03;
        }
        return false;
      });
      if (matched) {
        const pm =
          activeReading.pm25 !== undefined
            ? estimatePm25FromUsAqi(activeReading.pm25)
            : estimatePm25FromUsAqi(activeReading.aqi);
        map.set(matched.id, {
          aqi: activeReading.aqi,
          pm25: pm,
          source: "live",
        });
      }
    }
    return map;
  }, [liveOverrides, activeReading]);

  const anyLive = useMemo(() => {
    for (const v of stationValues.values()) {
      if (v.source === "live") return true;
    }
    return false;
  }, [stationValues]);

  // Fetch live AQICN Chiang Mai stations automatically when configured
  const syncLiveStations = useCallback(async () => {
    if (!aqicnConfigured) return;
    setSyncingLive(true);
    try {
      const res = await searchStations({ keyword: "chiang mai" });
      const updates: Record<string, StationReadingValue> = {};
      for (const remote of res.stations) {
        if (remote.aqi === null) continue;
        const rName = remote.stationName.toLowerCase();
        const match = CHIANG_MAI_STATIONS.find((st) => {
          if (st.id === "35t" && rName.includes("city hall")) return true;
          if (st.id === "36t" && rName.includes("yupparaj")) return true;
          if (st.id === "o24" && rName.includes("phuping")) return true;
          if (st.id === "o31" && (rName.includes("mueang na") || rName.includes("chiang dao")))
            return true;
          if (st.id === "o59" && rName.includes("hot")) return true;
          if (st.id === "o75" && rName.includes("mae chaem")) return true;
          if (remote.geo && remote.geo.length === 2) {
            return (
              Math.hypot(remote.geo[0] - st.lat, remote.geo[1] - st.lng) < 0.04
            );
          }
          return false;
        });
        if (match) {
          updates[match.id] = {
            aqi: remote.aqi,
            pm25: estimatePm25FromUsAqi(remote.aqi),
            source: "live",
          };
        }
      }
      if (Object.keys(updates).length > 0) {
        setLiveOverrides((prev) => ({ ...prev, ...updates }));
      }
    } catch {
      // keep baseline readings if search fails
    } finally {
      setSyncingLive(false);
    }
  }, [aqicnConfigured, searchStations]);

  useEffect(() => {
    void syncLiveStations();
  }, [syncLiveStations]);

  // Load Chiang Mai 25-district GeoJSON once (module-cached to avoid StrictMode abort noise)
  useEffect(() => {
    let active = true;
    loadDistrictsGeoJson()
      .then((json) => {
        if (active) setDistrictsRaw(json);
      })
      .catch(() => {
        if (active) setMapState("fallback");
      });
    return () => {
      active = false;
    };
  }, []);

  // Re-project floating HTML pins & leader lines with simple collision avoidance
  const projectMarkers = useCallback(() => {
    const map = mapRef.current;
    const overlay = markersRef.current;
    if (!map || !overlay) return;
    const width = overlay.clientWidth;
    const height = overlay.clientHeight;
    if (!width || !height) return;

    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];

    for (const st of CHIANG_MAI_STATIONS) {
      const pinEl = overlay.querySelector<HTMLElement>(
        `[data-cm-pin="${st.id}"]`,
      );
      const leadEl = overlay.querySelector<HTMLElement>(
        `[data-cm-lead="${st.id}"]`,
      );
      if (!pinEl || !leadEl) continue;

      const anchor = map.project([st.lng, st.lat]);
      const inView =
        anchor.x >= -30 &&
        anchor.x <= width + 30 &&
        anchor.y >= -30 &&
        anchor.y <= height + 30;

      if (!inView) {
        pinEl.hidden = true;
        leadEl.hidden = true;
        continue;
      }

      // Unhide before measuring offsetWidth so wide station labels aren't clipped at edges
      pinEl.hidden = false;
      const w = Math.max(pinEl.offsetWidth || 0, 128);
      const h = Math.max(pinEl.offsetHeight || 0, 48);
      const padX = 12;
      const padY = 12;
      const px = Math.min(Math.max(anchor.x, w / 2 + padX), width - w / 2 - padX);
      let py = Math.min(
        Math.max(h / 2 + padY, anchor.y - 44),
        height - h / 2 - padY,
      );

      for (let tries = 0; tries < 6; tries++) {
        const hit = placed.find(
          (p) =>
            Math.abs(p.x - px) < (p.w + w) * 0.52 &&
            Math.abs(p.y - py) < (p.h + h) * 0.56,
        );
        if (!hit) break;
        py = Math.min(
          Math.max(
            py > height * 0.5 ? py - (h + 8) : py + (h + 8),
            h / 2 + padY,
          ),
          height - h / 2 - padY,
        );
      }

      placed.push({ x: px, y: py, w, h });
      pinEl.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%)`;

      const dx = anchor.x - px;
      const dy = anchor.y - py;
      const len = Math.hypot(dx, dy);
      if (len > 14) {
        leadEl.hidden = false;
        leadEl.style.width = `${len.toFixed(1)}px`;
        leadEl.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`;
      } else {
        leadEl.hidden = true;
      }
    }

    for (const d of HISTORICAL_HOTSPOT_DISTRICTS) {
      const fireEl = overlay.querySelector<HTMLElement>(
        `[data-cm-fire="${d.code}"]`,
      );
      if (!fireEl) continue;
      if (!showHotspots) {
        fireEl.hidden = true;
        continue;
      }
      const pt = map.project([d.centroidLng, d.centroidLat]);
      const inView =
        pt.x >= 0 && pt.x <= width && pt.y >= 0 && pt.y <= height;
      fireEl.hidden = !inView;
      if (inView) {
        fireEl.style.transform = `translate(${pt.x.toFixed(1)}px, ${pt.y.toFixed(1)}px) translate(-50%, -50%)`;
      }
    }
  }, [showHotspots]);

  const selectStation = useCallback(
    (stationId: string, shouldFly = true) => {
      setSelectedStationId(stationId);
      setSelectedDistrictCode(null);
      const st = CHIANG_MAI_STATIONS.find((s) => s.id === stationId);
      if (st && shouldFly && mapRef.current) {
        mapRef.current.flyTo({
          center: [st.lng, st.lat],
          zoom: Math.max(mapRef.current.getZoom(), 11.4),
          pitch: is3D ? 55 : 0,
          duration: 900,
        });
      }
    },
    [is3D],
  );

  const handleLoadStationIntoDashboard = useCallback(
    async (st: ChiangMaiStation) => {
      if (!aqicnConfigured) return;
      setLoadingStationId(st.id);
      try {
        await refreshAirQuality({
          userId,
          lat: st.lat,
          lng: st.lng,
        });
      } catch {
        // Fallback to slug if geo fails
        try {
          await refreshAirQuality({ userId, location: st.aqicnSlug });
        } catch {
          // ignore
        }
      } finally {
        setLoadingStationId(null);
      }
    },
    [aqicnConfigured, refreshAirQuality, userId],
  );

  // Initialize MapLibre GL JS 3D Map
  useEffect(() => {
    if (!districtsRaw || !stageRef.current) return;
    if (!hasWebGL2()) {
      setMapState("fallback");
      return;
    }

    setMapState("loading");
    let cancelled = false;

    const timeoutId = window.setTimeout(() => {
      if (!cancelled) {
        setMapState((prev) => (prev === "loading" ? "fallback" : prev));
      }
    }, 14000);

    const narrow = stageRef.current.clientWidth < 520;
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: stageRef.current,
        style: "https://tiles.openfreemap.org/styles/positron",
        center: CITY_CENTER,
        zoom: narrow ? 10.25 : 10.85,
        pitch: 55,
        bearing: -20,
        minZoom: 5,
        maxZoom: 14,
        maxPitch: 70,
        maxBounds: [
          [95.2, 15.0],
          [102.6, 22.0],
        ],
        pixelRatio: Math.min(window.devicePixelRatio || 1, 1.6),
        attributionControl: false,
      });
    } catch {
      window.clearTimeout(timeoutId);
      setMapState("fallback");
      return;
    }

    mapRef.current = map;

    map.on("error", (ev) => {
      // Ignore individual DEM tile failures; only fallback if style never loaded
      if (!map.isStyleLoaded() && ev.error && !cancelled) {
        // Let timeout handle transient errors
      }
    });

    map.on("load", () => {
      if (cancelled) return;
      window.clearTimeout(timeoutId);

      // Clean up busy highway shields & low-zoom village clutter like the reference site
      const style = map.getStyle();
      for (const layer of style.layers ?? []) {
        if (layer.id.includes("shield")) {
          map.removeLayer(layer.id);
        } else if (
          layer.id === "label_other" ||
          layer.id === "label_village"
        ) {
          map.setLayerZoomRange(layer.id, 12, 24);
        }
      }

      // Add 3D elevation DEM (Terrarium) + hillshade
      if (!map.getSource("cm-dem")) {
        map.addSource("cm-dem", {
          type: "raster-dem",
          tiles: [
            "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
          ],
          encoding: "terrarium",
          tileSize: 256,
          maxzoom: 12,
        });
      }
      try {
        map.setTerrain({ source: "cm-dem", exaggeration: 1.4 });
      } catch {
        // Terrain optional on software renderers
      }
      if (!map.getLayer("cm-hillshade")) {
        map.addLayer(
          {
            id: "cm-hillshade",
            type: "hillshade",
            source: "cm-dem",
            paint: {
              "hillshade-shadow-color": "#44635b",
              "hillshade-highlight-color": "#fffef0",
              "hillshade-accent-color": "#8aa599",
              "hillshade-exaggeration": 0.52,
            },
          },
          map.getStyle().layers?.find((l) => l.type === "symbol")?.id,
        );
      }

      // District boundaries & 3D district extrusions
      map.addSource("cm-districts", {
        type: "geojson",
        data: buildDistrictsGeoJson(districtsRaw, stationValues),
      });

      const firstLabelId = map
        .getStyle()
        .layers?.find((l) => l.type === "symbol")?.id;

      map.addLayer(
        {
          id: "cm-areas",
          type: "fill",
          source: "cm-districts",
          paint: {
            "fill-color": ["get", "hue"],
            "fill-opacity": 0.22,
          },
        },
        firstLabelId,
      );

      map.addLayer(
        {
          id: "cm-district-height",
          type: "fill-extrusion",
          source: "cm-districts",
          filter: ["==", ["get", "monitored"], true],
          paint: {
            "fill-extrusion-color": ["get", "hue"],
            "fill-extrusion-height": ["get", "height"],
            "fill-extrusion-opacity": 0.32,
          },
        },
        firstLabelId,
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
            "line-dasharray": [3, 2],
          },
        },
        firstLabelId,
      );

      // 3D station columns
      map.addSource("cm-columns-src", {
        type: "geojson",
        data: buildColumnsGeoJson(stationValues),
      });

      map.addLayer({
        id: "cm-columns",
        type: "fill-extrusion",
        source: "cm-columns-src",
        paint: {
          "fill-extrusion-color": ["get", "hue"],
          "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-opacity": 0.94,
        },
      });

      map.on("click", "cm-columns", (e) => {
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (id) selectStation(id, true);
      });

      map.on("click", "cm-areas", (e) => {
        const hitColumn = map.queryRenderedFeatures(e.point, {
          layers: ["cm-columns"],
        });
        if (hitColumn.length > 0) return;
        const code = e.features?.[0]?.properties?.code as string | undefined;
        if (code) setSelectedDistrictCode(code);
      });

      map.on("mouseenter", "cm-columns", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "cm-columns", () => {
        map.getCanvas().style.cursor = "";
      });

      map.on("render", projectMarkers);
      map.on("move", () => {
        setBearing(Math.round(map.getBearing()));
        projectMarkers();
      });

      setMapState("ready");
      window.requestAnimationFrame(projectMarkers);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      mapRef.current = null;
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [districtsRaw, retryTick]);

  // Keep GeoJSON sources synced when live station readings change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || mapState !== "ready" || !districtsRaw) return;
    const distSrc = map.getSource("cm-districts") as GeoJSONSource | undefined;
    const colSrc = map.getSource("cm-columns-src") as GeoJSONSource | undefined;
    if (distSrc) distSrc.setData(buildDistrictsGeoJson(districtsRaw, stationValues));
    if (colSrc) colSrc.setData(buildColumnsGeoJson(stationValues));
    projectMarkers();
  }, [districtsRaw, mapState, projectMarkers, stationValues]);

  useEffect(() => {
    if (mapState === "ready") projectMarkers();
  }, [showHotspots, mapState, projectMarkers]);

  const handleCityView = () => {
    mapRef.current?.flyTo({
      center: CITY_CENTER,
      zoom: 10.85,
      pitch: is3D ? 55 : 0,
      bearing: -20,
      duration: 850,
    });
  };

  const handleProvinceView = () => {
    mapRef.current?.fitBounds(PROVINCE_BOUNDS, {
      padding: 36,
      pitch: is3D ? 18 : 0,
      bearing: 0,
      duration: 950,
    });
  };

  const handleToggle3D = () => {
    const next = !is3D;
    setIs3D(next);
    mapRef.current?.easeTo({
      pitch: next ? 55 : 0,
      duration: 600,
    });
  };

  const handleRotate = () => {
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({ bearing: map.getBearing() + 45, duration: 450 });
  };

  const handleToggleHotspots = () => {
    const next = !showHotspots;
    setShowHotspots(next);
    if (next) handleProvinceView();
  };

  const flatPaths = useMemo(
    () => (districtsRaw ? buildFlatPaths(districtsRaw) : []),
    [districtsRaw],
  );

  const selectedStation = CHIANG_MAI_STATIONS.find(
    (s) => s.id === selectedStationId,
  );
  const selectedStationVal = selectedStation
    ? stationValues.get(selectedStation.id)
    : undefined;
  const selectedDistrict = selectedDistrictCode
    ? CHIANG_MAI_DISTRICTS.find((d) => d.code === selectedDistrictCode)
    : null;
  const selectedDistrictAqi = selectedDistrict
    ? getDistrictAqi(selectedDistrict.code, stationValues)
    : null;
  const selectedDistrictBand = getThaiAqiBand(selectedDistrictAqi, isThai);

  return (
    <section
      className="cm-map-panel"
      data-large={largeText ? "true" : "false"}
      aria-label={t("Chiang Mai 3D dust map", "แผนที่ฝุ่น 3D เชียงใหม่")}
    >
      {/* Header */}
      <div className="cm-map-heading">
        <div>
          <h2>{t("Chiang Mai dust map", "แผนที่ฝุ่น 3D เชียงใหม่")}</h2>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            className="cm-map-badge"
            data-mode={anyLive ? "live" : "snapshot"}
          >
            {anyLive
              ? t("Live AQICN synced", "เชื่อมข้อมูลสด AQICN แล้ว")
              : t("6 Chiang Mai stations", "6 สถานีตรวจวัดเชียงใหม่")}
          </span>
          {aqicnConfigured && (
            <button
              type="button"
              className="da-icon-circle"
              onClick={() => void syncLiveStations()}
              disabled={syncingLive}
              aria-label={t("Refresh stations", "อัปเดตสถานี")}
              title={t("Refresh live AQICN stations", "อัปเดตค่าฝุ่นสดจาก AQICN")}
            >
              <RefreshCw size={16} className={syncingLive ? "spin" : ""} />
            </button>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div className="cm-map-toolbar">
        <div className="cm-map-chooser">
          <MapPin size={17} aria-hidden="true" />
          <select
            aria-label={t("Choose a station", "เลือกสถานีตรวจวัด")}
            value={selectedStationId}
            onChange={(e) => selectStation(e.target.value, true)}
          >
            {CHIANG_MAI_STATIONS.map((st) => {
              const val = stationValues.get(st.id);
              const name = isThai ? st.nameTh : st.nameEn;
              return (
                <option key={st.id} value={st.id}>
                  {`${st.id} · ${name} · AQI ${val?.aqi ?? "—"}`}
                </option>
              );
            })}
          </select>
          <ChevronDown size={17} aria-hidden="true" />
        </div>

        <div className="cm-map-tools">
          <button type="button" onClick={handleCityView}>
            <Focus size={16} aria-hidden="true" />
            {t("City", "ตัวเมือง")}
          </button>
          <button type="button" onClick={handleProvinceView}>
            <Layers size={16} aria-hidden="true" />
            {t("Province", "ทั้งจังหวัด")}
          </button>
          <button
            type="button"
            className="cm-map-switch"
            aria-pressed={!is3D}
            onClick={handleToggle3D}
            title={t("Toggle 3D tilt / 2D top-down", "สลับมุมมอง 3D / 2D")}
          >
            {is3D ? "2D" : "3D"}
          </button>
        </div>
      </div>

      {/* Map Viewport */}
      <div
        className="cm-map"
        data-ready={mapState === "ready" ? "true" : "false"}
      >
        <div ref={stageRef} className="cm-map-stage" />

        {/* Projected 3D Station Pins & Hotspot Badges */}
        {mapState === "ready" && (
          <div ref={markersRef} className="cm-map-markers">
            {CHIANG_MAI_STATIONS.map((st) => {
              const val = stationValues.get(st.id);
              const band = getThaiAqiBand(val?.aqi ?? null, isThai);
              const label = `${isThai ? st.nameTh : st.nameEn} · ${st.id} · AQI ${val?.aqi ?? "—"} · ${band.label}`;
              return (
                <div key={st.id}>
                  <div
                    className="cm-map-lead"
                    data-cm-lead={st.id}
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    data-cm-pin={st.id}
                    className="cm-map-pin"
                    aria-pressed={selectedStationId === st.id}
                    aria-label={label}
                    title={label}
                    onClick={() => selectStation(st.id, true)}
                  >
                    <span>
                      <i style={{ backgroundColor: band.hue }} />
                      {st.id} <b>{val?.aqi ?? "—"}</b>
                    </span>
                    <small>{band.label}</small>
                  </button>
                </div>
              );
            })}

            {HISTORICAL_HOTSPOT_DISTRICTS.map((d) => (
              <span
                key={d.code}
                data-cm-fire={d.code}
                className="cm-map-fire"
                hidden={!showHotspots}
                title={`${isThai ? d.nameTh : d.nameEn}: ${d.hotspots2024}`}
              >
                <Flame size={15} aria-hidden="true" />
                {d.hotspots2024}
              </span>
            ))}
          </div>
        )}

        {/* Loading Overlay */}
        {mapState === "loading" && (
          <div className="cm-map-wait">
            <div>
              {t(
                "Loading 3D Chiang Mai terrain & stations...",
                "กำลังโหลดภูมิประเทศ 3D และสถานีตรวจวัดเชียงใหม่...",
              )}
            </div>
          </div>
        )}

        {/* 2D SVG Fallback if WebGL unavailable */}
        {mapState === "fallback" && districtsRaw && (
          <div className="cm-map-flat">
            <div className="cm-map-plate">
              <svg
                viewBox="0 0 320 390"
                aria-label={t("Districts in Chiang Mai", "อำเภอในจังหวัดเชียงใหม่")}
              >
                <title>{t("Chiang Mai", "เชียงใหม่")}</title>
                {flatPaths.map(({ code, path }) => {
                  const dist = CHIANG_MAI_DISTRICTS.find((d) => d.code === code);
                  const aqi = getDistrictAqi(code, stationValues);
                  return (
                    <path
                      key={code}
                      role="button"
                      tabIndex={0}
                      aria-label={dist ? (isThai ? dist.nameTh : dist.nameEn) : code}
                      onClick={() => setSelectedDistrictCode(code)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedDistrictCode(code);
                        }
                      }}
                      d={path}
                      fill={getThaiAqiBand(aqi, isThai).hue}
                      fillRule="evenodd"
                      stroke="#fff"
                      strokeWidth="1.1"
                    />
                  );
                })}
                {CHIANG_MAI_STATIONS.map((st) => {
                  const [x, y] = projectMercatorFlat(st.lng, st.lat);
                  const [px, py] = FLAT_PIN_POSITIONS[st.id] ?? [x, y];
                  return (
                    <g key={st.id} pointerEvents="none">
                      <line x1={x} y1={y} x2={px} y2={py} stroke="#37585e" />
                      <circle
                        cx={x}
                        cy={y}
                        r="3"
                        stroke="white"
                        fill="#0f5254"
                      />
                    </g>
                  );
                })}
              </svg>

              {showHotspots &&
                HISTORICAL_HOTSPOT_DISTRICTS.map((d) => {
                  const [x, y] = projectMercatorFlat(
                    d.centroidLng,
                    d.centroidLat,
                  );
                  return (
                    <div
                      key={d.code}
                      className="cm-map-flatfire"
                      data-district={d.code}
                      style={{ left: `${x / 3.2}%`, top: `${y / 3.9}%` }}
                    >
                      <span className="cm-map-fire">
                        <Flame size={14} aria-hidden="true" />
                        {d.hotspots2024}
                      </span>
                    </div>
                  );
                })}

              {CHIANG_MAI_STATIONS.map((st) => {
                const [px, py] = FLAT_PIN_POSITIONS[st.id] ?? [160, 195];
                const val = stationValues.get(st.id);
                const band = getThaiAqiBand(val?.aqi ?? null, isThai);
                return (
                  <div
                    key={st.id}
                    className="cm-map-flatpin"
                    style={{ left: `${px / 3.2}%`, top: `${py / 3.9}%` }}
                  >
                    <button
                      type="button"
                      className="cm-map-pin"
                      aria-pressed={selectedStationId === st.id}
                      onClick={() => selectStation(st.id, false)}
                    >
                      <span>
                        <i style={{ backgroundColor: band.hue }} />
                        {st.id} <b>{val?.aqi ?? "—"}</b>
                      </span>
                      <small>{band.label}</small>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Map Controls (Compass / Zoom) */}
        {mapState === "ready" && (
          <div className="cm-map-buttons">
            <button
              type="button"
              onClick={handleRotate}
              aria-label={t(`Rotate map (${bearing}°)`, `หมุนแผนที่ (${bearing}°)`)}
              title={t("Rotate 45°", "หมุน 45°")}
            >
              <Compass
                size={19}
                style={{ transform: `rotate(${-bearing}deg)`, transition: "transform 0.25s ease" }}
              />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn({ duration: 300 })}
              aria-label={t("Zoom in", "ขยาย")}
            >
              <Plus size={19} />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut({ duration: 300 })}
              aria-label={t("Zoom out", "ย่อ")}
            >
              <Minus size={19} />
            </button>
          </div>
        )}

        {/* District Callout */}
        {selectedDistrict && (
          <div className="cm-map-callout" role="status">
            <div>
              <strong>
                {isThai ? selectedDistrict.nameTh : selectedDistrict.nameEn}
              </strong>
              <span>
                {selectedDistrictAqi !== null
                  ? `${t("AQI", "AQI")} ${selectedDistrictAqi} · ${selectedDistrictBand.label}`
                  : t("No monitoring station data", "ยังไม่มีสถานีตรวจวัดในอำเภอนี้")}
              </span>
              {selectedDistrict.code === "5001" && (
                <small>
                  {t("Mean of 35t and 36t", "ค่าเฉลี่ยจากสถานี 35t และ 36t")}
                </small>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedDistrictCode(null)}
              aria-label={t("Close", "ปิด")}
            >
              <X size={18} />
            </button>
          </div>
        )}
      </div>

      {/* Selected Station Detail Strip + Sync to Dashboard */}
      {selectedStation && (
        <div className="cm-selected-strip">
          <div className="cm-selected-info">
            <div className="cm-selected-title">
              <span
                className="cm-dot"
                style={{
                  backgroundColor: getThaiAqiBand(
                    selectedStationVal?.aqi ?? null,
                    isThai,
                  ).hue,
                }}
              />
              <strong>
                {isThai ? selectedStation.nameTh : selectedStation.nameEn}
              </strong>
              <span className="cm-selected-id">({selectedStation.id})</span>
            </div>
            <p className="cm-selected-sub">
              {isThai ? selectedStation.areaTh : selectedStation.areaEn} · AQI{" "}
              <strong>{selectedStationVal?.aqi ?? "—"}</strong> · PM2.5{" "}
              <strong>
                {selectedStationVal?.pm25 !== null &&
                selectedStationVal?.pm25 !== undefined
                  ? `${selectedStationVal.pm25} µg/m³`
                  : "—"}
              </strong>
              {selectedStation.noteEn
                ? ` · ${isThai ? selectedStation.noteTh : selectedStation.noteEn}`
                : ""}
            </p>
          </div>

          {aqicnConfigured && (
            <button
              type="button"
              className="da-primary"
              disabled={loadingStationId === selectedStation.id}
              onClick={() => void handleLoadStationIntoDashboard(selectedStation)}
            >
              <RefreshCw
                size={15}
                className={loadingStationId === selectedStation.id ? "spin" : ""}
              />
              {loadingStationId === selectedStation.id
                ? t("Syncing to AI...", "กำลังโหลดเข้าสู่ AI...")
                : t("Use for AI & Advice", "ใช้สถานีนี้กับ AI")}
            </button>
          )}
        </div>
      )}

      {/* Fallback Status */}
      {mapState === "fallback" && (
        <div className="cm-map-status">
          <span>
            {t(
              "3D WebGL view unavailable in this browser; showing 2D district plate.",
              "ไม่สามารถเปิดมุมมอง 3D WebGL ได้ชั่วคราว จึงแสดงแผนที่อำเภอแบบ 2D แทน",
            )}
          </span>
          <button type="button" onClick={() => setRetryTick((n) => n + 1)}>
            {t("Retry 3D", "ลองเปิด 3D อีกครั้ง")}
          </button>
        </div>
      )}

      {/* Legend */}
      <div className="cm-map-legend">
        <b>{t("AQI Scale", "ระดับค่าฝุ่น AQI")}</b>
        {THAI_AQI_BANDS.map((b) => (
          <span key={b.level}>
            <i style={{ backgroundColor: b.hue }} />
            {b.range} {isThai ? b.labelTh : b.labelEn}
          </span>
        ))}
        <span>
          <i style={{ backgroundColor: NO_DATA_HUE }} />
          {t("No station data", "ไม่มีสถานี")}
        </span>
      </div>

      <p className="cm-map-unit">
        {t(
          "Pin numbers show station AQI. 3D column height shows 24-hour PM2.5 concentration in µg/m³.",
          "ตัวเลขบนหมุดแสดงค่า AQI ของแต่ละสถานี ส่วนความสูงแท่ง 3D แสดงความเข้มข้น PM2.5 เฉลี่ย 24 ชม. (µg/m³)",
        )}
      </p>

      {showHotspots && (
        <p className="cm-map-history">
          {t(
            "Historical satellite fire hotspots (31 Mar 2024 peak): Chiang Dao 16 · Hot 11 · Mae Chaem 10 · Omkoi 10.",
            "จุดความร้อนย้อนหลัง (ช่วงพีค 31 มี.ค. 2567): เชียงดาว 16 · ฮอด 11 · แม่แจ่ม 10 · อมก๋อย 10 จุด",
          )}
        </p>
      )}

      {/* Bottom Actions */}
      <div className="cm-map-bottom">
        <button
          type="button"
          aria-pressed={showHotspots}
          onClick={handleToggleHotspots}
        >
          <Flame size={16} aria-hidden="true" />
          {t("Historical hotspots · 2024", "จุดความร้อนย้อนหลัง · 2567")}
        </button>

        <button type="button" onClick={onOpenHazeInfo}>
          <Mountain size={16} aria-hidden="true" />
          {t("Why does haze linger?", "ทำไมฝุ่นควันจึงสะสมในแอ่ง?")}
        </button>
      </div>

      <footer className="cm-map-credits">
        <a
          href="https://github.com/chingchai/OpenGISData-Thailand"
          target="_blank"
          rel="noreferrer"
        >
          OpenGISData-Thailand / DOPA (CC BY 4.0)
        </a>{" "}
        · Mapzen DEM ·{" "}
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{" "}
        · © OpenMapTiles · © OpenStreetMap ·{" "}
        <a href="https://aqicn.org/" target="_blank" rel="noreferrer">
          AQICN
        </a>
      </footer>
    </section>
  );
}
