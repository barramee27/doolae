import type { FeatureCollection, MultiPolygon, Polygon, Position } from "geojson";
import { districtAQI, districts, type Readings, type Station, source, stations } from "../data.ts";

import { bandName } from "../labels.ts";

export type Boundaries = FeatureCollection<MultiPolygon, { amp_code: string }>;
export const historical = districts.filter((d) => d.hotspots_reported_2024_03_31 >= 10);

export function quality(aqi: number | null, thai: boolean) {
  // The two city stations can have a fractional mean. Keep the value unrounded.
  const band =
    aqi == null ? undefined : source.aqi_bands.find((b) => b.max_aqi === null || aqi <= b.max_aqi);
  return {
    hue: band?.hue ?? "#cbd5e1",
    label: bandName(band?.level ?? -1, thai),
  };
}

export async function loadDistricts(signal: AbortSignal): Promise<Boundaries> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/doolae-chiangmai-districts.geojson`, {
    signal,
  });
  if (!res.ok) throw new Error("District file unavailable");
  const data: Boundaries = await res.json();
  if (
    data.type !== "FeatureCollection" ||
    !Array.isArray(data.features) ||
    data.features.length !== districts.length ||
    !districts.every((d) =>
      data.features.some(
        (f) =>
          f.properties?.amp_code === d.code &&
          f.geometry?.type === "MultiPolygon" &&
          f.geometry.coordinates.every((poly) =>
            poly.every(
              (ring) =>
                ring.length >= 4 && ring.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)),
            ),
          ),
      ),
    )
  )
    throw new Error("Invalid district boundaries");
  return data;
}

export function districtsGeo(data: Boundaries, values: Readings) {
  return {
    ...data,
    features: data.features.map(({ geometry, properties: { amp_code: code } }) => {
      const aqi = districtAQI(code, values);
      return {
        type: "Feature" as const,
        geometry,
        properties: {
          code,
          monitored: aqi !== null,
          hue: quality(aqi, false).hue,
          height: (aqi ?? 0) * 15,
        },
      };
    }),
  };
}

// Small geodesic circles use the exact supplied station coordinates as centers.
function footprint({ lng, lat }: Station): Position[] {
  const ring: Position[] = [];
  const radius = 0.62 / 6371;
  const rad = Math.PI / 180;
  const phi = lat * rad;
  for (let i = 0; i < 28; i++) {
    const theta = (-i / 28) * 2 * Math.PI;
    const y = Math.asin(
      Math.sin(phi) * Math.cos(radius) + Math.cos(phi) * Math.sin(radius) * Math.cos(theta),
    );
    const x = Math.atan2(
      Math.sin(theta) * Math.sin(radius) * Math.cos(phi),
      Math.cos(radius) - Math.sin(phi) * Math.sin(y),
    );
    ring.push([lng + x / rad, y / rad]);
  }
  ring.push(ring[0]);
  return ring;
}

const footprints = stations.map(footprint);
export const columnHeight = (value: number | null | undefined) => (value ?? 0) * 110;

export function stationsGeo(values: Readings): FeatureCollection<Polygon> {
  return {
    type: "FeatureCollection",
    features: stations.map(({ id }, index) => ({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [footprints[index]] },
      properties: {
        id,
        hue: quality(values.get(id)?.aqi ?? null, false).hue,
        height: columnHeight(values.get(id)?.pm),
      },
    })),
  };
}

// The fallback uses a north-up Mercator projection fitted to the full province.
export function flatPoint(lng: number, lat: number) {
  const degrees = Math.PI / 180;
  const mercator = (y: number) => Math.asinh(Math.tan(y * degrees)) / degrees;
  return [(lng - 98.808) * 106 + 160, (mercator(20.147) - mercator(lat)) * 106 + 28];
}

export function paths(data: Boundaries) {
  return data.features.map(({ properties, geometry }) => ({
    code: properties.amp_code,
    path: geometry.coordinates
      .flatMap((polygon) =>
        polygon.map(
          (ring) =>
            "M" +
            ring
              .map(([lon, lat]) =>
                flatPoint(lon, lat)
                  .map((n) => n.toFixed(2))
                  .join(","),
              )
              .join("L") +
            "Z",
        ),
      )
      .join(" "),
  }));
}
