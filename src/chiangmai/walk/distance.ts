export const goal = 60;

export function allowsDistance(level: number | null, sim: boolean) {
  return !sim && (level === 0 || level === 1 || level === 2);
}

interface Fix {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
}

// Keep a single anchor in memory. Count only movement beyond the reported
// uncertainty, and never join two fixes across a long gap or a vehicle-speed jump.
export function distanceMeter() {
  let anchor: Fix | undefined;
  let total = 0;
  return ({ coords, timestamp }: Pick<GeolocationPosition, "coords" | "timestamp">) => {
    const { latitude, longitude, accuracy } = coords;
    if (
      ![latitude, longitude, accuracy, timestamp].every(Number.isFinite) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180 ||
      accuracy <= 0 ||
      accuracy > 15
    )
      return null;
    const point = { latitude, longitude, accuracy, timestamp };
    if (!anchor || timestamp - anchor.timestamp > 90000) {
      anchor = point;
      return total;
    }
    const seconds = (timestamp - anchor.timestamp) / 1000;
    if (seconds <= 0) return total;
    const rad = Math.PI / 180;
    const north = (latitude - anchor.latitude) * rad;
    const east =
      (longitude - anchor.longitude) * rad * Math.cos(((latitude + anchor.latitude) * rad) / 2);
    const metres = 6371000 * Math.hypot(north, east);
    if (metres < Math.max(5, accuracy, anchor.accuracy)) return total;
    anchor = point;
    if (metres / seconds <= 3) total = Math.min(goal, total + metres);
    return total;
  };
}
