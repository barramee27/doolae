import { activities, conditions, type Activity, type Condition } from "../../src/chiangmai/rules.ts";

export interface AdviceRequest {
  level: number;
  activity: Activity;
  profile: Condition[];
  thai: boolean;
  consent: boolean;
}

export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};

export function unavailable(error: string, status: number) {
  return Response.json({ error }, { status, headers: privateHeaders });
}

export function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function validRequest(x: unknown): x is AdviceRequest {
  if (!isObject(x) || Object.keys(x).length !== 5) return false;
  const { level, activity, profile, thai, consent } = x;
  return (
    typeof level === "number" &&
    Number.isInteger(level) &&
    level >= 0 &&
    level <= 4 &&
    typeof activity === "string" &&
    Object.hasOwn(activities, activity) &&
    typeof thai === "boolean" &&
    typeof consent === "boolean" &&
    Array.isArray(profile) &&
    profile.length <= Object.keys(conditions).length &&
    profile.every((v: unknown) => typeof v === "string" && Object.hasOwn(conditions, v)) &&
    new Set(profile).size === profile.length
  );
}

// Bound chunked requests and provider responses even when Content-Length is absent.
export async function limitedBytes(message: Request | Response, max: number) {
  if (!message.body || Number(message.headers.get("content-length")) > max) {
    throw new RangeError("Invalid size");
  }
  const reader = message.body.getReader();
  const pieces: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    size += next.value.byteLength;
    if (size > max) {
      void reader.cancel().catch(() => undefined);
      throw new RangeError("Too large");
    }
    pieces.push(next.value);
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const piece of pieces) {
    result.set(piece, offset);
    offset += piece.length;
  }
  return result;
}

export async function readAdvice(request: Request): Promise<AdviceRequest | Response> {
  if (request.method !== "POST") return unavailable("post_required", 405);
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  const url = new URL(request.url);
  if ((site && site !== "same-origin") || (origin ? origin !== url.origin : site !== "same-origin")) {
    return unavailable("same_origin_required", 403);
  }
  if (url.search) return unavailable("invalid_request", 400);
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") {
    return unavailable("json_required", 415);
  }
  try {
    const body: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(await limitedBytes(request, 1024)),
    );
    if (!validRequest(body)) return unavailable("invalid_request", 400);
    if (body.profile.length && !body.consent) return unavailable("consent_required", 403);
    return body;
  } catch (err) {
    return err instanceof RangeError
      ? unavailable("size_limit", 413)
      : unavailable("invalid_request", 400);
  }
}

// Per warm instance only. No IP, session, or patient identifiers are stored.
// The caller supplies a finite key made solely from public scenario/template choices.
export function cachedProvider<T>(ttlMs: number, callsPerMinute: number) {
  const cache = new Map<string, { until: number; value: Promise<T> }>();
  let reset = 0;
  let count = 0;
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const now = Date.now();
    const found = cache.get(key);
    if (found && found.until > now) return found.value;
    if (now >= reset) {
      reset = now + 60_000;
      count = 0;
    }
    if (count >= callsPerMinute) return Promise.reject(new Error("Provider limit"));
    count++;
    const value = load().catch((error: unknown) => {
      if (cache.get(key)?.value === value) cache.delete(key);
      throw error;
    });
    if (cache.size >= 20) {
      const first = cache.keys().next();
      if (!first.done) cache.delete(first.value);
    }
    cache.set(key, { until: now + ttlMs, value });
    return value;
  };
}

export async function providerJson(
  url: string,
  auth: Record<string, string>,
  data: object,
): Promise<unknown> {
  const response = await fetch(url, {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(data),
    redirect: "error",
    signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) throw new Error("Provider unavailable");
  return JSON.parse(new TextDecoder().decode(await limitedBytes(response, 256 * 1024)));
}
