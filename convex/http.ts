import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { env, httpAction } from "./_generated/server";
import {
  buildGarminEndpointUrls,
  GARMIN_AUTHORIZE_URL,
  generatePkcePair,
  generateRandomToken,
  getSiteUrl,
  normalizeSummaryKind,
  parseGarminPayloadBatch,
  resolveGarminCredentials,
} from "./garminHelpers";

const http = httpRouter();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

function redirectWithParams(
  baseUrl: string,
  params: Record<string, string>,
): Response {
  let target: URL;
  try {
    target = new URL(baseUrl);
  } catch {
    target = new URL(getSiteUrl());
  }
  for (const [k, v] of Object.entries(params)) {
    target.searchParams.set(k, v);
  }
  return new Response(null, {
    status: 302,
    headers: { Location: target.toString() },
  });
}

function resolveSafeReturnTo(rawReturnTo: string | null, fallbackUrl?: string): string {
  const defaultTarget = fallbackUrl ?? getSiteUrl();
  if (!rawReturnTo) return defaultTarget;
  try {
    const parsed = new URL(rawReturnTo);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Fall back to default
  }
  return defaultTarget;
}

/**
 * Step 1 of Garmin Connect OAuth 2.0 PKCE flow.
 * GET /api/garmin/oauth/start?userId=<id>&returnTo=<url>
 */
http.route({
  path: "/garmin/oauth/start",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const reqUrl = new URL(request.url);
    const userId = reqUrl.searchParams.get("userId")?.trim();
    const creds = resolveGarminCredentials(env);
    const returnTo = resolveSafeReturnTo(
      reqUrl.searchParams.get("returnTo"),
      creds.appUrl,
    );

    if (!userId) {
      return jsonResponse({ error: "Missing required userId query parameter." }, 400);
    }

    if (!creds.isLive || !creds.clientId) {
      return redirectWithParams(returnTo, {
        garmin_status: "demo_required",
        garmin_message:
          "Garmin OAuth credentials are not configured; use automatic Demo Mode.",
      });
    }

    const state = generateRandomToken(24);
    const { codeVerifier, codeChallenge } = await generatePkcePair();
    const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes

    await ctx.runMutation(internal.garminData.createOAuthState, {
      state,
      userId,
      codeVerifier,
      returnTo,
      expiresAt,
    });

    const urls = buildGarminEndpointUrls(getSiteUrl());
    const authUrl = new URL(GARMIN_AUTHORIZE_URL);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("client_id", creds.clientId);
    authUrl.searchParams.set("code_challenge", codeChallenge);
    authUrl.searchParams.set("code_challenge_method", "S256");
    authUrl.searchParams.set("redirect_uri", urls.oauthCallbackUrl);
    authUrl.searchParams.set("state", state);

    return new Response(null, {
      status: 302,
      headers: { Location: authUrl.toString() },
    });
  }),
});

/**
 * Step 2 of Garmin Connect OAuth 2.0 PKCE flow.
 * GET /api/garmin/oauth/callback?code=...&state=...
 */
http.route({
  path: "/garmin/oauth/callback",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const reqUrl = new URL(request.url);
    const creds = resolveGarminCredentials(env);
    const fallbackReturn = creds.appUrl ?? getSiteUrl();

    const errorParam = reqUrl.searchParams.get("error");
    const state = reqUrl.searchParams.get("state")?.trim();
    const code = reqUrl.searchParams.get("code")?.trim();

    if (errorParam) {
      return redirectWithParams(fallbackReturn, {
        garmin_status: "denied",
        garmin_message: errorParam,
      });
    }

    if (!state || !code) {
      return redirectWithParams(fallbackReturn, {
        garmin_status: "error",
        garmin_message: "Missing OAuth code or state parameter.",
      });
    }

    const pending = await ctx.runMutation(internal.garminData.consumeOAuthState, {
      state,
    });

    if (!pending) {
      return redirectWithParams(fallbackReturn, {
        garmin_status: "error",
        garmin_message: "OAuth state expired or invalid. Please try connecting again.",
      });
    }

    try {
      const urls = buildGarminEndpointUrls(getSiteUrl());
      await ctx.runAction(internal.garmin.exchangeOAuthCode, {
        userId: pending.userId,
        code,
        codeVerifier: pending.codeVerifier,
        redirectUri: urls.oauthCallbackUrl,
      });

      return redirectWithParams(pending.returnTo, {
        garmin_status: "connected",
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Garmin OAuth token exchange failed.";
      return redirectWithParams(pending.returnTo, {
        garmin_status: "error",
        garmin_message: message.slice(0, 180),
      });
    }
  }),
});

/**
 * Unified Garmin Push / Ping / Deregistration / UserPermissions webhook handler.
 * Responds HTTP 200 immediately (Garmin requires <= 30s) and schedules Ping pulls asynchronously.
 */
const handleGarminWebhook = httpAction(async (ctx, request) => {
  const reqUrl = new URL(request.url);
  const creds = resolveGarminCredentials(env);

  // Verify shared webhook secret if configured in Convex env vars
  if (creds.webhookToken) {
    const supplied =
      reqUrl.searchParams.get("token") ??
      request.headers.get("x-garmin-webhook-token");
    if (supplied !== creds.webhookToken) {
      return jsonResponse({ error: "Invalid or missing webhook token." }, 401);
    }
  }

  // Only allow demo source tagging when live Garmin credentials are not configured
  const isDemoHeader = request.headers.get("x-doolae-demo") === "1";
  const source: "garmin" | "demo" =
    !creds.isLive && isDemoHeader ? "demo" : "garmin";

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ error: "Expected valid JSON payload." }, 400);
  }

  // Optional hint from per-summary-type URL suffix (e.g. /api/garmin/webhooks/dailies)
  const segments = reqUrl.pathname.split("/").filter(Boolean);
  const lastSegment = segments[segments.length - 1] ?? "";
  const hintSummaryKind =
    lastSegment === "webhooks" ||
    lastSegment === "push" ||
    lastSegment === "ping"
      ? null
      : normalizeSummaryKind(lastSegment);

  const parsed = parseGarminPayloadBatch(rawBody, { hintSummaryKind });

  // 1. Handle deregistrations
  let deregisteredCount = 0;
  for (const garminUserId of parsed.deregistrations) {
    const res = await ctx.runMutation(
      internal.garminData.handleDeregistrationByGarminUserId,
      { garminUserId, source },
    );
    deregisteredCount += res.affectedUsers;
  }

  // 2. Handle permission updates
  for (const change of parsed.permissionChanges) {
    await ctx.runMutation(internal.garminData.updatePermissionsByGarminUserId, {
      garminUserId: change.garminUserId,
      permissions: change.permissions,
      source,
    });
  }

  // 3. Schedule asynchronous Ping/Pull fetches so we return HTTP 200 immediately
  for (const ping of parsed.pings) {
    await ctx.runMutation(internal.garminData.logWebhookEvent, {
      garminUserId: ping.garminUserId,
      deliveryType: "ping",
      summaryType: ping.summaryKind,
      itemCount: 1,
      source,
      status: "queued",
      detail: `Queued async Ping pull for ${ping.summaryKind}`,
    });
    await ctx.scheduler.runAfter(0, internal.garmin.pullPingCallback, {
      summaryType: ping.summaryKind,
      garminUserId: ping.garminUserId,
      callbackURL: ping.callbackURL,
    });
  }

  // 4. Ingest Push wellness summaries directly
  const pushCount =
    parsed.dailies.length +
    parsed.hrvs.length +
    parsed.stresses.length +
    parsed.pulseOxes.length +
    parsed.respirations.length +
    parsed.sleeps.length;

  let ingestedCount = 0;
  if (pushCount > 0) {
    const res = await ctx.runMutation(
      internal.garminData.ingestParsedSummaryBatch,
      {
        source,
        deliveryType: "push",
        dailies: parsed.dailies,
        hrvs: parsed.hrvs,
        stresses: parsed.stresses,
        pulseOxes: parsed.pulseOxes,
        respirations: parsed.respirations,
        sleeps: parsed.sleeps,
      },
    );
    ingestedCount = res.totalIngested;
  }

  // Log unhandled summary keys (e.g., moveIQ, epochs) and still return 200 so Garmin does not retry
  if (parsed.ignoredKeys.length > 0 && pushCount === 0 && parsed.pings.length === 0) {
    await ctx.runMutation(internal.garminData.logWebhookEvent, {
      deliveryType: "push",
      summaryType: parsed.ignoredKeys.join(","),
      itemCount: 0,
      source,
      status: "ignored",
      detail: "Acknowledged unsupported Garmin summary key(s) with HTTP 200.",
    });
  }

  return jsonResponse({
    ok: true,
    source,
    ingested: ingestedCount,
    pingsQueued: parsed.pings.length,
    deregistered: deregisteredCount,
    permissionsUpdated: parsed.permissionChanges.length,
    ignoredKeys: parsed.ignoredKeys,
  });
});

http.route({
  path: "/garmin/webhooks",
  method: "POST",
  handler: handleGarminWebhook,
});

http.route({
  path: "/garmin/webhooks/push",
  method: "POST",
  handler: handleGarminWebhook,
});

http.route({
  path: "/garmin/webhooks/ping",
  method: "POST",
  handler: handleGarminWebhook,
});

http.route({
  path: "/garmin/webhooks/deregistration",
  method: "POST",
  handler: handleGarminWebhook,
});

// Supports per-summary-type portal URLs (e.g. /api/garmin/webhooks/dailies, /hrv, /pulseOx, /sleeps)
http.route({
  pathPrefix: "/garmin/webhooks/",
  method: "POST",
  handler: handleGarminWebhook,
});

http.route({
  path: "/garmin/webhooks/health",
  method: "GET",
  handler: httpAction(async () => {
    const creds = resolveGarminCredentials(env);
    return jsonResponse({
      ok: true,
      mode: creds.isLive ? "live" : "demo",
      service: "doolae-garmin-webhooks",
    });
  }),
});

export default http;
