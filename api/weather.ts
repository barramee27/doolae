import { stations } from "../src/chiangmai/data.ts";
const valid = (v: unknown, l: number, r: number) =>
  typeof v === "number" && Number.isFinite(v) && v >= l && v <= r;
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("station");
  const station = stations.find((st) => st.id === id);
  if (!station) return Response.json({ error: "Unknown station" }, { status: 400 });
  const params = new URLSearchParams({
    latitude: String(station.lat),
    longitude: String(station.lng),
    current: "temperature_2m,relative_humidity_2m",
    timezone: "Asia/Bangkok",
  });
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
      signal: AbortSignal.timeout(6500),
      redirect: "error",
    });
    if (!r.ok) throw Error("Weather service unavailable");
    const { current } = await r.json();
    if (
      !current ||
      !valid(current.temperature_2m, -70, 70) ||
      !valid(current.relative_humidity_2m, 0, 100) ||
      typeof current.time !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(current.time)
    )
      throw Error("Invalid weather data");
    return Response.json(
      { temp: current.temperature_2m, humidity: current.relative_humidity_2m, time: current.time },
      { headers: { "Cache-Control": "public, max-age=300, s-maxage=900" } },
    );
  } catch {
    return Response.json({ error: "Weather unavailable" }, { status: 502 });
  }
}
