import {
  cachedProvider,
  limitedBytes,
  privateHeaders,
  readAdvice,
  unavailable,
} from "./_lib/sponsor.ts";
import { plan } from "../src/chiangmai/rules.ts";
import { thaiPlan } from "../src/chiangmai/plan-th.ts";

const speech = cachedProvider<Uint8Array<ArrayBuffer>>(10 * 60_000, 12);

export async function POST(request: Request): Promise<Response> {
  const input = await readAdvice(request);
  if (input instanceof Response) return input;
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  const voice = process.env.ELEVENLABS_VOICE_ID?.trim() || "JBFqnCBsd6RMkjVDRZzb";
  if (!key || !/^[a-zA-Z0-9_-]{8,80}$/.test(voice)) return unavailable("voice_not_configured", 503);
  const { level, activity, profile, thai } = input;
  const { headline, step, note } = plan(level, activity, profile);
  const text = thai
    ? [headline, step, note].map(thaiPlan).join("  ")
    : [`${headline}.`, step, note].join(" ");
  try {
    const audio = await speech(`${voice}:${text}`, async () => {
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`,
        {
          method: "POST",
          redirect: "error",
          headers: { "Content-Type": "application/json", Accept: "audio/mpeg", "xi-api-key": key },
          body: JSON.stringify({
            text,
            model_id: thai ? "eleven_v3" : "eleven_flash_v2_5",
            language_code: thai ? "th" : "en",
          }),
          signal: AbortSignal.timeout(8500),
        },
      );
      if (!response.ok || !/^audio\/(mpeg|mp3)(;|$)/i.test(response.headers.get("content-type") ?? "")) {
        throw new Error("No speech");
      }
      const bytes = await limitedBytes(response, 2_000_000);
      const id3 = bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51;
      const frame = bytes[0] === 255 && (bytes[1] & 224) === 224;
      if (bytes.length < 10 || (!id3 && !frame)) throw new Error("Invalid audio");
      return bytes;
    });
    return new Response(audio, { headers: { ...privateHeaders, "Content-Type": "audio/mpeg" } });
  } catch {
    return unavailable("voice_unavailable", 503);
  }
}

export function GET() {
  return Response.json(
    { available: Boolean(process.env.ELEVENLABS_API_KEY?.trim()) },
    { headers: privateHeaders },
  );
}
