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
import {
  computeHmacSha256Hex,
  constantTimeEqual,
  type OrderStatus,
  resolveShoppingProviderConfig,
} from "./shoppingHelpers";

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

function resolveSafeReturnTo(
  rawReturnTo: string | null,
  fallbackUrl?: string,
): string {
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
 * Step 1 of Garmin Connect Developer Program OAuth 2.0 PKCE flow.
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
      return jsonResponse(
        { error: "Missing required userId query parameter." },
        400,
      );
    }

    if (!creds.oauthConfigured || !creds.clientId) {
      return redirectWithParams(returnTo, {
        garmin_status: "error",
        garmin_message:
          "GARMIN_CLIENT_ID and GARMIN_CLIENT_SECRET are not configured. Set them in Convex env vars or connect via Garmin Personal API.",
      });
    }

    const state = generateRandomToken(24);
    const { codeVerifier, codeChallenge } = await generatePkcePair();
    const expiresAt = Date.now() + 10 * 60 * 1000;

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
 * Step 2 of Garmin Connect Developer Program OAuth 2.0 PKCE flow.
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

    const pending = await ctx.runMutation(
      internal.garminData.consumeOAuthState,
      { state },
    );

    if (!pending) {
      return redirectWithParams(fallbackReturn, {
        garmin_status: "error",
        garmin_message:
          "OAuth state expired or invalid. Please try connecting again.",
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
        err instanceof Error
          ? err.message
          : "Garmin OAuth token exchange failed.";
      return redirectWithParams(pending.returnTo, {
        garmin_status: "error",
        garmin_message: message.slice(0, 180),
      });
    }
  }),
});

/**
 * Production Garmin Push / Ping / Deregistration / UserPermissions webhook handler.
 * Responds HTTP 200 immediately (Garmin requires <= 30s) and schedules Ping pulls asynchronously.
 */
const handleGarminWebhook = httpAction(async (ctx, request) => {
  const reqUrl = new URL(request.url);
  const creds = resolveGarminCredentials(env);

  if (creds.webhookToken) {
    const supplied =
      reqUrl.searchParams.get("token") ??
      request.headers.get("x-garmin-webhook-token");
    if (supplied !== creds.webhookToken) {
      return jsonResponse({ error: "Invalid or missing webhook token." }, 401);
    }
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return jsonResponse({ error: "Expected valid JSON payload." }, 400);
  }

  const segments = reqUrl.pathname.split("/").filter(Boolean);
  const lastSegment = segments[segments.length - 1] ?? "";
  const hintSummaryKind =
    lastSegment === "webhooks" ||
    lastSegment === "push" ||
    lastSegment === "ping"
      ? null
      : normalizeSummaryKind(lastSegment);

  const parsed = parseGarminPayloadBatch(rawBody, { hintSummaryKind });

  let deregisteredCount = 0;
  for (const garminUserId of parsed.deregistrations) {
    const res = await ctx.runMutation(
      internal.garminData.handleDeregistrationByGarminUserId,
      { garminUserId },
    );
    deregisteredCount += res.affectedUsers;
  }

  for (const change of parsed.permissionChanges) {
    await ctx.runMutation(internal.garminData.updatePermissionsByGarminUserId, {
      garminUserId: change.garminUserId,
      permissions: change.permissions,
    });
  }

  for (const ping of parsed.pings) {
    await ctx.runMutation(internal.garminData.logWebhookEvent, {
      garminUserId: ping.garminUserId,
      deliveryType: "ping",
      summaryType: ping.summaryKind,
      itemCount: 1,
      status: "queued",
      detail: `Queued async Ping pull for ${ping.summaryKind}`,
    });
    await ctx.scheduler.runAfter(0, internal.garmin.pullPingCallback, {
      summaryType: ping.summaryKind,
      garminUserId: ping.garminUserId,
      callbackURL: ping.callbackURL,
    });
  }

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

  if (
    parsed.ignoredKeys.length > 0 &&
    pushCount === 0 &&
    parsed.pings.length === 0
  ) {
    await ctx.runMutation(internal.garminData.logWebhookEvent, {
      deliveryType: "push",
      summaryType: parsed.ignoredKeys.join(","),
      itemCount: 0,
      status: "ignored",
      detail: "Acknowledged unsupported Garmin summary key(s) with HTTP 200.",
    });
  }

  return jsonResponse({
    ok: true,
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
      oauthConfigured: creds.oauthConfigured,
      personalEnvKeyConfigured: creds.personalEnvKeyConfigured,
      service: "doolae-garmin-webhooks",
    });
  }),
});

http.route({
  path: "/shopping/health",
  method: "GET",
  handler: httpAction(async () => {
    const cfg = resolveShoppingProviderConfig(env);
    return jsonResponse({
      ok: true,
      service: "doolae-air-quality-shopping-agent",
      ...cfg,
    });
  }),
});

/**
 * Inbound order fulfillment webhook for external checkout executors & Zinc API callbacks.
 * POST /api/shopping/orders/webhook
 */
http.route({
  path: "/shopping/orders/webhook",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const reqUrl = new URL(request.url);
    const rawText = await request.text();
    const webhookSecret = env.PURCHASE_WEBHOOK_SECRET?.trim();

    if (webhookSecret) {
      const suppliedToken =
        reqUrl.searchParams.get("token") ??
        request.headers.get("x-shopping-webhook-token");
      const suppliedSignature = request.headers.get("x-doolae-signature");

      let authorized = false;
      if (suppliedToken && constantTimeEqual(suppliedToken, webhookSecret)) {
        authorized = true;
      } else if (suppliedSignature) {
        const expected = await computeHmacSha256Hex(webhookSecret, rawText);
        if (constantTimeEqual(suppliedSignature.toLowerCase(), expected)) {
          authorized = true;
        }
      }

      if (!authorized) {
        return jsonResponse(
          { error: "Invalid or missing shopping webhook secret/signature." },
          401,
        );
      }
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Expected valid JSON payload." }, 400);
    }

    // Normalize both generic checkout webhook payloads and Zinc webhook payloads
    const rawType =
      typeof payload._type === "string" ? payload._type.toLowerCase() : "";
    const rawStatus =
      typeof payload.status === "string"
        ? payload.status.toLowerCase()
        : rawType === "order_response"
          ? "ordered"
          : rawType === "error"
            ? "failed"
            : rawType === "tracking"
              ? "shipped"
              : "ordered";

    const statusMap: Record<string, OrderStatus> = {
      processing: "processing",
      pending: "processing",
      confirmed: "ordered",
      ordered: "ordered",
      succeeded: "ordered",
      shipped: "shipped",
      in_transit: "shipped",
      delivered: "delivered",
      cancelled: "cancelled",
      canceled: "cancelled",
      failed: "failed",
      error: "failed",
    };
    const mappedStatus: OrderStatus = statusMap[rawStatus] ?? "processing";

    const externalOrderId =
      typeof payload.externalOrderId === "string"
        ? payload.externalOrderId
        : typeof payload.request_id === "string"
          ? payload.request_id
          : undefined;
    const orderId =
      typeof payload.orderId === "string" ? payload.orderId : undefined;
    const idempotencyKey =
      typeof payload.idempotencyKey === "string"
        ? payload.idempotencyKey
        : typeof payload.idempotency_key === "string"
          ? payload.idempotency_key
          : undefined;

    const trackingObj = Array.isArray(payload.tracking)
      ? (payload.tracking[0] as Record<string, unknown> | undefined)
      : undefined;
    const trackingNumber =
      typeof payload.trackingNumber === "string"
        ? payload.trackingNumber
        : typeof trackingObj?.tracking_number === "string"
          ? trackingObj.tracking_number
          : undefined;
    const trackingUrl =
      typeof payload.trackingUrl === "string"
        ? payload.trackingUrl
        : typeof trackingObj?.tracking_url === "string"
          ? trackingObj.tracking_url
          : undefined;
    const failureReason =
      typeof payload.failureReason === "string"
        ? payload.failureReason
        : typeof payload.message === "string" && mappedStatus === "failed"
          ? payload.message
          : undefined;

    if (!orderId && !externalOrderId && !idempotencyKey) {
      return jsonResponse(
        {
          error:
            "Payload must include orderId, externalOrderId (or request_id), or idempotencyKey.",
        },
        400,
      );
    }

    const result = await ctx.runMutation(
      internal.shoppingData.applyOrderWebhookUpdate,
      {
        orderId,
        externalOrderId,
        idempotencyKey,
        status: mappedStatus,
        trackingNumber,
        trackingUrl,
        failureReason,
      },
    );

    return jsonResponse({ ok: result.updated, ...result }, result.updated ? 200 : 404);
  }),
});

export default http;
