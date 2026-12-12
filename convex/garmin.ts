import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, env, internalAction } from "./_generated/server";
import {
  ALLOWED_GARMIN_CALLBACK_HOSTS,
  GARMIN_TOKEN_REFRESH_BUFFER_MS,
  GARMIN_TOKEN_URL,
  GARMIN_USER_ID_URL,
  GARMIN_USER_PERMISSIONS_URL,
  GARMIN_USER_REGISTRATION_URL,
  normalizeSummaryKind,
  parseGarminPayloadBatch,
  resolveGarminCredentials,
} from "./garminHelpers";
import {
  computeDateWindow,
  decodePersonalJwtClaims,
  GARMIN_PERSONAL_TOKEN_PATH,
  GARMIN_PERSONAL_TOKEN_REFRESH_WINDOW_MS,
  parsePersonalDailySummaries,
  parsePersonalHrvSummaries,
  parsePersonalSleepSummaries,
  parsePersonalSpo2Day,
  resolvePersonalApiBaseUrl,
} from "./garminPersonalHelpers";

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

async function exchangePersonalApiKeyForBearerToken(
  baseUrl: string,
  apiKey: string,
): Promise<{ accessToken: string; expiresAtMs: number; subject?: string }> {
  const resp = await fetch(`${baseUrl}${GARMIN_PERSONAL_TOKEN_PATH}`, {
    method: "POST",
    headers: {
      Accept: "*/*",
      Authorization: `ApiKey ${apiKey.trim()}`,
    },
  });

  if (!resp.ok) {
    const errText = await resp.text();
    if (resp.status === 401 || resp.status === 403) {
      throw new ConvexError(
        "Garmin rejected this Personal API key (HTTP 401/403). Verify the key was copied completely and has not expired or been revoked in Garmin Connect.",
      );
    }
    throw new ConvexError(
      `Garmin Personal API token exchange failed (HTTP ${resp.status}): ${errText.slice(0, 240)}`,
    );
  }

  const accessToken = (await resp.text()).trim();
  const { expiresAtMs, subject } = decodePersonalJwtClaims(accessToken);
  return { accessToken, expiresAtMs, subject };
}

async function fetchPersonalJson(
  baseUrl: string,
  path: string,
  bearerToken: string,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const resp = await fetch(`${baseUrl}${path}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${bearerToken}`,
    },
  });

  // Garmin Personal API returns 204 No Content for empty date ranges
  if (resp.status === 204) {
    return { ok: true, status: 204, data: null };
  }

  if (!resp.ok) {
    return { ok: false, status: resp.status, data: null };
  }

  const text = await resp.text();
  if (!text.trim()) {
    return { ok: true, status: resp.status, data: null };
  }

  return { ok: true, status: resp.status, data: JSON.parse(text) as unknown };
}

async function pullPersonalWindow(params: {
  baseUrl: string;
  bearerToken: string;
  garminUserId: string;
  startDate: string;
  endDate: string;
}) {
  const { baseUrl, bearerToken, garminUserId, startDate, endDate } = params;

  const [dailyRes, hrvRes, sleepRangeRes, sleepTodayRes, spo2TodayRes] =
    await Promise.all([
      fetchPersonalJson(
        baseUrl,
        `/usersummary-service/v2/dailysummaries?startDate=${startDate}&endDate=${endDate}`,
        bearerToken,
      ),
      fetchPersonalJson(
        baseUrl,
        `/hrv-service/hrv/daily/${startDate}/${endDate}`,
        bearerToken,
      ),
      fetchPersonalJson(
        baseUrl,
        `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${startDate}&endDate=${endDate}`,
        bearerToken,
      ),
      fetchPersonalJson(
        baseUrl,
        `/sleep-service/sleep/dailySleep?date=${endDate}`,
        bearerToken,
      ),
      fetchPersonalJson(
        baseUrl,
        `/wellness-service/wellness/daily/spo2acclimation/${endDate}`,
        bearerToken,
      ),
    ]);

  // Surface 401 so caller can refresh the 24h bearer token once
  if (
    dailyRes.status === 401 ||
    hrvRes.status === 401 ||
    sleepRangeRes.status === 401
  ) {
    const err = new Error("UNAUTHORIZED_PERSONAL_TOKEN");
    throw err;
  }

  const dailyBundle = dailyRes.ok
    ? parsePersonalDailySummaries(dailyRes.data, garminUserId)
    : { dailies: [], stresses: [], pulseOxes: [], respirations: [] };

  const hrvs = hrvRes.ok
    ? parsePersonalHrvSummaries(hrvRes.data, garminUserId)
    : [];

  const sleepMap = new Map<
    string,
    ReturnType<typeof parsePersonalSleepSummaries>[number]
  >();
  if (sleepRangeRes.ok) {
    for (const s of parsePersonalSleepSummaries(
      sleepRangeRes.data,
      garminUserId,
    )) {
      sleepMap.set(s.calendarDate, s);
    }
  }
  if (sleepTodayRes.ok) {
    for (const s of parsePersonalSleepSummaries(
      sleepTodayRes.data,
      garminUserId,
    )) {
      sleepMap.set(s.calendarDate, s);
    }
  }
  const sleeps = Array.from(sleepMap.values());

  // Supplement today's SpO2 if DailySummaryV2 did not include pulseOx
  if (
    spo2TodayRes.ok &&
    !dailyBundle.pulseOxes.some((p) => p.calendarDate === endDate)
  ) {
    const spo2Day = parsePersonalSpo2Day(
      spo2TodayRes.data,
      garminUserId,
      endDate,
    );
    if (spo2Day) {
      dailyBundle.pulseOxes.push(spo2Day);
    }
  }

  return {
    dailies: dailyBundle.dailies,
    hrvs,
    stresses: dailyBundle.stresses,
    pulseOxes: dailyBundle.pulseOxes,
    respirations: dailyBundle.respirations,
    sleeps,
  };
}

/**
 * Connects a real individual Garmin Connect account via Garmin's official Personal API
 * (https://personal.connectapi.garmin.com). Works locally and in production with zero
 * partner approval wait. Credentials are stored server-side only.
 */
export const connectGarminPersonalApi = action({
  args: {
    userId: v.string(),
    apiKey: v.optional(v.string()),
    todayDate: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{
    garminUserId: string;
    totalIngested: number;
    startDate: string;
    endDate: string;
  }> => {
    const creds = resolveGarminCredentials(env);
    const providedKey = args.apiKey?.trim();
    const usesEnvKey = !providedKey && Boolean(creds.personalApiKey);
    const effectiveKey = providedKey || creds.personalApiKey;

    if (!effectiveKey) {
      throw new ConvexError(
        "Provide your Garmin Personal API key or configure GARMIN_PERSONAL_API_KEY in Convex environment variables.",
      );
    }

    const baseUrl = resolvePersonalApiBaseUrl(creds.personalApiBaseUrl);
    const token = await exchangePersonalApiKeyForBearerToken(
      baseUrl,
      effectiveKey,
    );

    // Verify token against Garmin user profile settings to confirm live account access
    let garminUserId = token.subject ?? `personal-${args.userId.slice(0, 12)}`;
    let deviceName = "Garmin Connect (Personal API)";
    const profileRes = await fetchPersonalJson(
      baseUrl,
      "/userprofile-service/userprofile/settings",
      token.accessToken,
    );
    if (
      profileRes.ok &&
      profileRes.data &&
      typeof profileRes.data === "object"
    ) {
      const profile = profileRes.data as Record<string, unknown>;
      const profileId =
        typeof profile.id === "number" || typeof profile.id === "string"
          ? String(profile.id)
          : typeof profile.userProfileId === "number" ||
              typeof profile.userProfileId === "string"
            ? String(profile.userProfileId)
            : undefined;
      if (profileId) {
        garminUserId = `garmin-${profileId}`;
      }
      if (typeof profile.displayName === "string" && profile.displayName.trim()) {
        deviceName = `Garmin Personal API (${profile.displayName.trim()})`;
      }
    }

    await ctx.runMutation(internal.garminData.savePersonalConnectionAndKey, {
      userId: args.userId,
      garminUserId,
      apiKey: usesEnvKey ? undefined : effectiveKey,
      usesEnvKey,
      accessToken: token.accessToken,
      tokenExpiresAt: token.expiresAtMs,
      deviceName,
    });

    const { startDate, endDate } = computeDateWindow(args.todayDate, 7);
    const pulled = await pullPersonalWindow({
      baseUrl,
      bearerToken: token.accessToken,
      garminUserId,
      startDate,
      endDate,
    });

    const ingested = await ctx.runMutation(
      internal.garminData.ingestParsedSummaryBatch,
      {
        deliveryType: "personal_pull",
        targetUserId: args.userId,
        dailies: pulled.dailies,
        hrvs: pulled.hrvs,
        stresses: pulled.stresses,
        pulseOxes: pulled.pulseOxes,
        respirations: pulled.respirations,
        sleeps: pulled.sleeps,
      },
    );

    if (ingested.totalIngested === 0) {
      await ctx.runMutation(internal.garminData.logWebhookEvent, {
        userId: args.userId,
        garminUserId,
        deliveryType: "personal_pull",
        summaryType: "personal_sync",
        itemCount: 0,
        status: "ingested",
        detail: `Connected to Garmin Personal API (${startDate}..${endDate}); no wellness summaries recorded yet in window.`,
      });
    }

    return {
      garminUserId,
      totalIngested: ingested.totalIngested,
      startDate,
      endDate,
    };
  },
});

async function runPersonalSyncForUser(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ctx: any,
  userId: string,
  todayDate?: string,
): Promise<{ totalIngested: number; startDate: string; endDate: string }> {
  const creds = resolveGarminCredentials(env);
  const keyDoc = await ctx.runQuery(internal.garminData.getPersonalKeyForUser, {
    userId,
  });
  if (!keyDoc) {
    throw new ConvexError(
      "No Garmin Personal API credentials found for this user. Connect your Garmin Personal API key first.",
    );
  }

  const effectiveKey = keyDoc.usesEnvKey
    ? creds.personalApiKey
    : keyDoc.apiKey;
  if (!effectiveKey) {
    await ctx.runMutation(internal.garminData.markConnectionNeedsReauth, {
      userId,
    });
    throw new ConvexError(
      "GARMIN_PERSONAL_API_KEY is no longer configured. Reconnect with your Personal API key.",
    );
  }

  const baseUrl = resolvePersonalApiBaseUrl(creds.personalApiBaseUrl);
  let accessToken: string = keyDoc.accessToken;

  if (
    keyDoc.tokenExpiresAt - Date.now() <=
    GARMIN_PERSONAL_TOKEN_REFRESH_WINDOW_MS
  ) {
    const fresh = await exchangePersonalApiKeyForBearerToken(
      baseUrl,
      effectiveKey,
    );
    accessToken = fresh.accessToken;
    await ctx.runMutation(internal.garminData.updatePersonalBearerToken, {
      userId,
      accessToken: fresh.accessToken,
      tokenExpiresAt: fresh.expiresAtMs,
    });
  }

  const { startDate, endDate } = computeDateWindow(todayDate, 7);

  let pulled;
  try {
    pulled = await pullPersonalWindow({
      baseUrl,
      bearerToken: accessToken,
      garminUserId: keyDoc.garminUserId,
      startDate,
      endDate,
    });
  } catch (err) {
    if (
      err instanceof Error &&
      err.message === "UNAUTHORIZED_PERSONAL_TOKEN"
    ) {
      // Token may have been revoked early; force-exchange once
      try {
        const fresh = await exchangePersonalApiKeyForBearerToken(
          baseUrl,
          effectiveKey,
        );
        await ctx.runMutation(internal.garminData.updatePersonalBearerToken, {
          userId,
          accessToken: fresh.accessToken,
          tokenExpiresAt: fresh.expiresAtMs,
        });
        pulled = await pullPersonalWindow({
          baseUrl,
          bearerToken: fresh.accessToken,
          garminUserId: keyDoc.garminUserId,
          startDate,
          endDate,
        });
      } catch {
        await ctx.runMutation(internal.garminData.markConnectionNeedsReauth, {
          userId,
        });
        throw new ConvexError(
          "Garmin Personal API key was rejected. Generate a new key in Garmin Connect and reconnect.",
        );
      }
    } else {
      throw err;
    }
  }

  const ingested: { totalIngested: number } = await ctx.runMutation(
    internal.garminData.ingestParsedSummaryBatch,
    {
      deliveryType: "personal_pull",
      targetUserId: userId,
      dailies: pulled.dailies,
      hrvs: pulled.hrvs,
      stresses: pulled.stresses,
      pulseOxes: pulled.pulseOxes,
      respirations: pulled.respirations,
      sleeps: pulled.sleeps,
    },
  );

  return {
    totalIngested: ingested.totalIngested,
    startDate,
    endDate,
  };
}

export const syncGarminPersonalNow = action({
  args: {
    userId: v.string(),
    todayDate: v.optional(v.string()),
  },
  handler: async (
    ctx,
    args,
  ): Promise<{ totalIngested: number; startDate: string; endDate: string }> => {
    return await runPersonalSyncForUser(ctx, args.userId, args.todayDate);
  },
});

export const syncAllPersonalConnections = internalAction({
  args: {},
  handler: async (ctx): Promise<{ checked: number; synced: number; failed: number }> => {
    const active = await ctx.runQuery(
      internal.garminData.getActivePersonalConnections,
      {},
    );
    let synced = 0;
    let failed = 0;
    for (const conn of active) {
      try {
        await runPersonalSyncForUser(ctx, conn.userId);
        synced += 1;
      } catch {
        failed += 1;
      }
    }
    return { checked: active.length, synced, failed };
  },
});

// ---- Garmin Business OAuth 2.0 PKCE + Ping/Pull Actions ----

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
        "Garmin OAuth credentials (GARMIN_CLIENT_ID / GARMIN_CLIENT_SECRET) are not configured in Convex environment variables.",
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
      throw new Error(
        "Garmin OAuth token response missing access or refresh token.",
      );
    }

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
  handler: async (
    ctx,
  ): Promise<{ checked: number; refreshed: number; failed: number }> => {
    const creds = resolveGarminCredentials(env);
    if (!creds.oauthConfigured || !creds.clientId || !creds.clientSecret) {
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

export const disconnectGarmin = action({
  args: { userId: v.string() },
  handler: async (
    ctx,
    { userId },
  ): Promise<{ disconnected: boolean; mode: string }> => {
    const conn = await ctx.runQuery(internal.garminData.getConnectionForUser, {
      userId,
    });
    if (!conn) {
      return { disconnected: true, mode: "none" };
    }

    if (conn.mode === "oauth") {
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
          // Clear local tokens even if Garmin already invalidated the grant
        }
      }
    }

    await ctx.runMutation(internal.garminData.disconnectUserConnection, {
      userId,
    });
    return { disconnected: true, mode: conn.mode };
  },
});
