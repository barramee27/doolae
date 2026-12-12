import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, env, internalAction } from "./_generated/server";
import {
  ALLOWED_GARMIN_CALLBACK_HOSTS,
  buildDemoGarminPayloads,
  buildGarminEndpointUrls,
  GARMIN_TOKEN_REFRESH_BUFFER_MS,
  GARMIN_TOKEN_URL,
  GARMIN_USER_ID_URL,
  GARMIN_USER_PERMISSIONS_URL,
  GARMIN_USER_REGISTRATION_URL,
  getSiteUrl,
  normalizeSummaryKind,
  parseGarminPayloadBatch,
  resolveGarminCredentials,
} from "./garminHelpers";

interface GarminTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
  scope?: string;
}

async function requestGarminTokenRefresh(params: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}): Promise<GarminTokenResponse> {
  const form = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: params.clientId,
    client_secret: params.clientSecret,
    refresh_token: params.refreshToken,
  });

  const resp = await fetch(GARMIN_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(
      `Garmin token refresh failed (${resp.status}): ${errText.slice(0, 300)}`,
    );
  }

  return (await resp.json()) as GarminTokenResponse;
}

async function postDemoPayloadToWebhook(
  payload: Record<string, unknown>,
  webhookToken?: string,
): Promise<{ deliveredViaHttp: boolean; status?: number }> {
  const urls = buildGarminEndpointUrls(getSiteUrl());
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Doolae-Demo": "1",
  };
  if (webhookToken) {
    headers["X-Garmin-Webhook-Token"] = webhookToken;
  }

  const resp = await fetch(urls.unifiedWebhookUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(
      `Demo webhook POST failed (${resp.status}): ${errText.slice(0, 200)}`,
    );
  }

  return { deliveredViaHttp: true, status: resp.status };
}

export const exchangeOAuthCode = internalAction({
  args: {
    userId: v.string(),
    code: v.string(),
    codeVerifier: v.string(),
    redirectUri: v.string(),
  },
  handler: async (ctx, args): Promise<{ garminUserId: string }> => {
    const creds = resolveGarminCredentials(env);
    if (!creds.clientId || !creds.clientSecret) {
      throw new Error(
        "Garmin OAuth credentials are not configured in Convex environment variables.",
      );
    }

    const form = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code: args.code,
      code_verifier: args.codeVerifier,
      redirect_uri: args.redirectUri,
    });

    const tokenResp = await fetch(GARMIN_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });

    if (!tokenResp.ok) {
      const errBody = await tokenResp.text();
      throw new Error(
        `Garmin OAuth token exchange failed (${tokenResp.status}): ${errBody.slice(0, 300)}`,
      );
    }

    const tokens = (await tokenResp.json()) as GarminTokenResponse;
    if (!tokens.access_token || !tokens.refresh_token) {
      throw new Error("Garmin OAuth token response missing access or refresh token.");
    }

    // Fetch persistent Garmin API User ID (primary identifier for Push/Ping webhooks)
    const userIdResp = await fetch(GARMIN_USER_ID_URL, {
      method: "GET",
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!userIdResp.ok) {
      const errBody = await userIdResp.text();
      throw new Error(
        `Failed to fetch Garmin User ID (${userIdResp.status}): ${errBody.slice(0, 200)}`,
      );
    }
    const userIdJson = (await userIdResp.json()) as { userId?: string };
    const garminUserId = userIdJson.userId;
    if (!garminUserId) {
      throw new Error("Garmin /wellness-api/rest/user/id did not return userId.");
    }

    // Fetch user-granted permissions (best-effort)
    let permissions: string[] = [];
    try {
      const permResp = await fetch(GARMIN_USER_PERMISSIONS_URL, {
        method: "GET",
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (permResp.ok) {
        const permJson: unknown = await permResp.json();
        if (Array.isArray(permJson)) {
          permissions = permJson.filter(
            (p): p is string => typeof p === "string",
          );
        }
      }
    } catch {
      // Non-fatal: permissions will still arrive via userPermissionsChange webhook
    }

    const now = Date.now();
    // Garmin spec recommends subtracting >= 600s from expires_in to ensure timely refresh
    const expiresInSec = Math.max(60, (tokens.expires_in ?? 86400) - 600);
    const expiresAt = now + expiresInSec * 1000;
    const refreshTokenExpiresAt = tokens.refresh_token_expires_in
      ? now + tokens.refresh_token_expires_in * 1000
      : undefined;

    await ctx.runMutation(internal.garminData.saveTokensAndConnection, {
      userId: args.userId,
      garminUserId,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      tokenType: tokens.token_type ?? "bearer",
      scope: tokens.scope,
      expiresAt,
      refreshTokenExpiresAt,
      permissions,
    });

    return { garminUserId };
  },
});

export const refreshExpiringTokens = internalAction({
  args: {},
  handler: async (ctx): Promise<{ checked: number; refreshed: number; failed: number }> => {
    const creds = resolveGarminCredentials(env);
    if (!creds.isLive || !creds.clientId || !creds.clientSecret) {
      return { checked: 0, refreshed: 0, failed: 0 };
    }

    const thresholdMs = Date.now() + GARMIN_TOKEN_REFRESH_BUFFER_MS * 2;
    const expiring = await ctx.runQuery(internal.garminData.getExpiringTokens, {
      thresholdMs,
    });

    let refreshed = 0;
    let failed = 0;

    for (const tokenDoc of expiring) {
      try {
        const next = await requestGarminTokenRefresh({
          clientId: creds.clientId,
          clientSecret: creds.clientSecret,
          refreshToken: tokenDoc.refreshToken,
        });
        const now = Date.now();
        const expiresInSec = Math.max(60, (next.expires_in ?? 86400) - 600);
        await ctx.runMutation(internal.garminData.updateRefreshedTokens, {
          userId: tokenDoc.userId,
          accessToken: next.access_token,
          refreshToken: next.refresh_token,
          tokenType: next.token_type ?? "bearer",
          scope: next.scope,
          expiresAt: now + expiresInSec * 1000,
          refreshTokenExpiresAt: next.refresh_token_expires_in
            ? now + next.refresh_token_expires_in * 1000
            : undefined,
        });
        refreshed += 1;
      } catch {
        failed += 1;
        await ctx.runMutation(internal.garminData.markConnectionNeedsReauth, {
          userId: tokenDoc.userId,
        });
      }
    }

    return { checked: expiring.length, refreshed, failed };
  },
});

/**
 * Asynchronous Ping/Pull callback fetcher scheduled by the webhook HTTP action
 * AFTER responding HTTP 200 to Garmin (required by Garmin's 30s Ping timeout).
 */
export const pullPingCallback = internalAction({
  args: {
    summaryType: v.string(),
    garminUserId: v.string(),
    callbackURL: v.string(),
  },
  handler: async (ctx, args): Promise<{ ingested: number }> => {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(args.callbackURL);
    } catch {
      await ctx.runMutation(internal.garminData.logWebhookEvent, {
        garminUserId: args.garminUserId,
        deliveryType: "ping",
        summaryType: args.summaryType,
        itemCount: 0,
        source: "garmin",
        status: "error",
        detail: "Rejected malformed callbackURL in Garmin Ping payload.",
      });
      return { ingested: 0 };
    }

    if (
      parsedUrl.protocol !== "https:" ||
      !ALLOWED_GARMIN_CALLBACK_HOSTS.has(parsedUrl.hostname)
    ) {
      await ctx.runMutation(internal.garminData.logWebhookEvent, {
        garminUserId: args.garminUserId,
        deliveryType: "ping",
        summaryType: args.summaryType,
        itemCount: 0,
        source: "garmin",
        status: "error",
        detail: `Blocked untrusted callbackURL host: ${parsedUrl.hostname}`,
      });
      return { ingested: 0 };
    }

    const tokenDocs = await ctx.runQuery(
      internal.garminData.getTokensByGarminUserId,
      { garminUserId: args.garminUserId },
    );
    const tokenDoc = tokenDocs[0];
    if (!tokenDoc) {
      await ctx.runMutation(internal.garminData.logWebhookEvent, {
        garminUserId: args.garminUserId,
        deliveryType: "ping",
        summaryType: args.summaryType,
        itemCount: 0,
        source: "garmin",
        status: "ignored",
        detail: "No server-side OAuth token found for Garmin userId.",
      });
      return { ingested: 0 };
    }

    let accessToken = tokenDoc.accessToken;
    const creds = resolveGarminCredentials(env);
    if (
      tokenDoc.expiresAt <= Date.now() + GARMIN_TOKEN_REFRESH_BUFFER_MS &&
      creds.clientId &&
      creds.clientSecret
    ) {
      try {
        const refreshed = await requestGarminTokenRefresh({
          clientId: creds.clientId,
          clientSecret: creds.clientSecret,
          refreshToken: tokenDoc.refreshToken,
        });
        accessToken = refreshed.access_token;
        const now = Date.now();
        const expiresInSec = Math.max(
          60,
          (refreshed.expires_in ?? 86400) - 600,
        );
        await ctx.runMutation(internal.garminData.updateRefreshedTokens, {
          userId: tokenDoc.userId,
          accessToken: refreshed.access_token,
          refreshToken: refreshed.refresh_token,
          tokenType: refreshed.token_type ?? "bearer",
          scope: refreshed.scope,
          expiresAt: now + expiresInSec * 1000,
          refreshTokenExpiresAt: refreshed.refresh_token_expires_in
            ? now + refreshed.refresh_token_expires_in * 1000
            : undefined,
        });
      } catch {
        await ctx.runMutation(internal.garminData.markConnectionNeedsReauth, {
          userId: tokenDoc.userId,
        });
        return { ingested: 0 };
      }
    }

    const pullResp = await fetch(parsedUrl.toString(), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    });

    if (pullResp.status === 401) {
      await ctx.runMutation(internal.garminData.markConnectionNeedsReauth, {
        userId: tokenDoc.userId,
      });
      return { ingested: 0 };
    }

    if (!pullResp.ok) {
      const errText = await pullResp.text();
      await ctx.runMutation(internal.garminData.logWebhookEvent, {
        userId: tokenDoc.userId,
        garminUserId: args.garminUserId,
        deliveryType: "ping",
        summaryType: args.summaryType,
        itemCount: 0,
        source: "garmin",
        status: "error",
        detail: `Ping pull failed (${pullResp.status}): ${errText.slice(0, 180)}`,
      });
      return { ingested: 0 };
    }

    const body: unknown = await pullResp.json();
    const kind = normalizeSummaryKind(args.summaryType);
    const parsed = parseGarminPayloadBatch(body, {
      hintSummaryKind: kind,
      fallbackGarminUserId: args.garminUserId,
    });

    const ingestResult: { totalIngested: number } = await ctx.runMutation(
      internal.garminData.ingestParsedSummaryBatch,
      {
        source: "garmin",
        deliveryType: "ping",
        dailies: parsed.dailies,
        hrvs: parsed.hrvs,
        stresses: parsed.stresses,
        pulseOxes: parsed.pulseOxes,
        respirations: parsed.respirations,
        sleeps: parsed.sleeps,
      },
    );

    return { ingested: ingestResult.totalIngested };
  },
});

/**
 * Automatic demo onboarding flow when Garmin OAuth env vars are absent.
 * Seeds 5 days of realistic Garmin Health API payloads through the real
 * /api/garmin/webhooks HTTP ingestion endpoint.
 */
export const connectDemoAndSeed = action({
  args: { userId: v.string() },
  handler: async (
    ctx,
    { userId },
  ): Promise<{ garminUserId: string; webhooksSent: number; deliveredViaHttp: boolean }> => {
    const creds = resolveGarminCredentials(env);
    if (creds.isLive) {
      throw new Error(
        "Live Garmin OAuth credentials are configured; use the real Garmin OAuth flow instead of demo mode.",
      );
    }

    const shortId = userId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12) || "user";
    const garminUserId = `demo-garmin-${shortId}`;

    await ctx.runMutation(internal.garminData.upsertDemoConnection, {
      userId,
      garminUserId,
      deviceName: "Garmin Forerunner 965 (Demo)",
    });

    const payloads = buildDemoGarminPayloads(garminUserId, "initial_seed");
    let webhooksSent = 0;

    for (const payload of payloads) {
      await postDemoPayloadToWebhook(payload, creds.webhookToken);
      webhooksSent += 1;
    }

    return { garminUserId, webhooksSent, deliveredViaHttp: true };
  },
});

/**
 * Triggers a realistic Garmin Push webhook POST for an existing demo connection.
 */
export const simulateDemoWebhookSync = action({
  args: {
    userId: v.string(),
    scenario: v.union(v.literal("normal_sync"), v.literal("smoke_strain")),
  },
  handler: async (
    ctx,
    { userId, scenario },
  ): Promise<{ webhooksSent: number; scenario: string }> => {
    const creds = resolveGarminCredentials(env);
    if (creds.isLive) {
      throw new Error("Demo webhook simulation is disabled when live Garmin credentials are set.");
    }

    const conn = await ctx.runQuery(internal.garminData.getConnectionForUser, {
      userId,
    });
    if (!conn || conn.status !== "connected") {
      throw new Error("Connect demo Garmin first before simulating a webhook sync.");
    }

    const payloads = buildDemoGarminPayloads(conn.garminUserId, scenario);
    for (const payload of payloads) {
      await postDemoPayloadToWebhook(payload, creds.webhookToken);
    }

    return { webhooksSent: payloads.length, scenario };
  },
});

/**
 * Disconnects Garmin. In live mode, calls DELETE /wellness-api/rest/user/registration
 * per Garmin's OAuth 2.0 PKCE spec. In demo mode, posts a real deregistrations webhook.
 */
export const disconnectGarmin = action({
  args: { userId: v.string() },
  handler: async (ctx, { userId }): Promise<{ disconnected: boolean; mode: string }> => {
    const conn = await ctx.runQuery(internal.garminData.getConnectionForUser, {
      userId,
    });
    if (!conn) {
      return { disconnected: true, mode: "none" };
    }

    if (conn.mode === "live") {
      const tokenDoc = await ctx.runQuery(internal.garminData.getTokensForUser, {
        userId,
      });
      if (tokenDoc) {
        try {
          await fetch(GARMIN_USER_REGISTRATION_URL, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${tokenDoc.accessToken}` },
          });
        } catch {
          // Always clear local tokens even if Garmin already invalidated the grant
        }
      }
      await ctx.runMutation(internal.garminData.disconnectUserConnection, {
        userId,
      });
      return { disconnected: true, mode: "live" };
    }

    const creds = resolveGarminCredentials(env);
    await postDemoPayloadToWebhook(
      {
        deregistrations: [{ userId: conn.garminUserId }],
      },
      creds.webhookToken,
    );
    return { disconnected: true, mode: "demo" };
  },
});
