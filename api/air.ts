import { readings } from "../server/air.ts";
export async function GET() {
  try {
    return Response.json(await readings(), {
      headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch {
    return Response.json(
      { error: "Air4Thai unavailable" },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
