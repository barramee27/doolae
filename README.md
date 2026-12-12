# doolae — Production Garmin Health Integration & Personalized Air Quality

**doolae** is a personal air-quality assistant built on **Convex + Vite + React + TypeScript**. It connects to your **real Garmin Connect account** — either locally right now via **Garmin's official Personal API (`https://personal.connectapi.garmin.com`)** or in multi-user production via **Garmin Connect Developer Program OAuth 2.0 PKCE + Push/Ping webhooks** — and pairs your live biometrics with real **AQICN (`https://aqicn.org/api`)** station data.

There is **no mock or demo data** anywhere in this codebase; every metric, token exchange, sync, and AQI reading comes exclusively from live Garmin and AQICN APIs.

## Stack

- **Backend**: [Convex](https://docs.convex.dev/) (schema, reactive queries, mutations, actions, HTTP actions, cron jobs, typed `env`)
- **Frontend**: Vite 6 + React 19 + TypeScript
- **Hosting**: `@convex-dev/static-hosting` mounted at `/`, with app HTTP actions under `/api` (`defineApp({ httpPrefix: "/api" })`)
- **Wearable APIs**:
  1. **Garmin Connect Personal API** (`https://personal.connectapi.garmin.com`) — official self-serve API key flow for individual accounts (works immediately on `localhost` with zero partner review and no webhook tunnel).
  2. **Garmin Connect Developer Program Health API** — OAuth 2.0 with PKCE (`S256`) + Push, Ping/Pull, Deregistration, and User Permissions webhooks for multi-user deployments.
- **Air Quality API**: [AQICN / World Air Quality Index JSON API](https://aqicn.org/api/) (`https://api.waqi.info/feed/...`)

---

## Connect Your Real Garmin Locally (Step by Step)

### 1. Install dependencies

```bash
npm install
```

### 2. Start the local Convex backend

In Terminal 1:

```bash
CONVEX_AGENT_MODE=anonymous npx convex dev
```

This runs the local Convex backend at `http://127.0.0.1:3210` and HTTP actions at `http://127.0.0.1:3211`.

### 3. Get your real Garmin Personal API Key

1. Sign in to [Garmin Connect Web → Account Settings](https://connect.garmin.com/modern/settings).
2. Open **Personal API Key** and select **Create Key**.
3. Copy the key immediately (Garmin only displays it once).

You can either:
- **Paste it directly** into the **"Connect your Garmin"** card in the UI (stored server-side only in `garminPersonalKeys`, never returned by any query), **OR**
- **Set it as a Convex environment variable**:
  ```bash
  npx convex env set GARMIN_PERSONAL_API_KEY 'your-personal-api-key'
  ```

### 4. Set your real AQICN token (for Chiang Mai or any station worldwide)

Get a free token at [aqicn.org/data-platform/token](https://aqicn.org/data-platform/token/) and set it on Convex:

```bash
npx convex env set AQICN_TOKEN 'your-aqicn-token'
```

### 5. Start the Vite frontend

In Terminal 2:

```bash
npm run dev
```

Open `http://localhost:5173`, connect your Garmin Personal API key, and your real last 7 days of daily summaries, resting heart rate, overnight HRV, SpO2, respiration, stress, Body Battery, and sleep will sync immediately (and refresh automatically every 30 minutes via `convex/crons.ts`).

### 6. Typecheck & Production Build

```bash
npm run typecheck
npm run build
```

---

## Production Deploy (`@convex-dev/static-hosting`)

From a machine logged into Convex:

```bash
npx convex login
npm run deploy
```

`npm run deploy` runs `npx @convex-dev/static-hosting deploy`, building `dist/`, deploying `convex/`, and uploading static frontend assets to Convex storage at `https://<deployment>.convex.site/` alongside HTTP actions at `https://<deployment>.convex.site/api/...`.

---

## Convex Environment Variables

Set per deployment via the Convex Dashboard or CLI (`npx convex env set NAME 'value'`):

| Variable | When Needed | Purpose |
| --- | --- | --- |
| `GARMIN_PERSONAL_API_KEY` | Optional (Personal API) | Server-side Garmin Connect Personal API key for one-click Personal API connection. Alternatively, users can submit their own key via the UI (stored server-side only). |
| `GARMIN_PERSONAL_API_BASE_URL` | Optional | Override base URL for Garmin Personal API (defaults to `https://personal.connectapi.garmin.com`). |
| `GARMIN_CLIENT_ID` | Production multi-user OAuth | Garmin OAuth 2.0 Client ID (legacy `GARMIN_CONSUMER_KEY` alias also supported). |
| `GARMIN_CLIENT_SECRET` | Production multi-user OAuth | Garmin OAuth 2.0 Client Secret (legacy `GARMIN_CONSUMER_SECRET` alias also supported). Stored server-side only. |
| `GARMIN_WEBHOOK_TOKEN` | Recommended in prod | Shared secret verified on incoming Garmin webhook calls via `?token=<value>` query parameter or `X-Garmin-Webhook-Token` header. |
| `APP_URL` | Optional | Fallback frontend URL to redirect to after OAuth callback (defaults to `CONVEX_SITE_URL` or the `returnTo` query parameter). |
| `AQICN_TOKEN` | Required for live AQI | Free API token from [aqicn.org/data-platform/token](https://aqicn.org/data-platform/token/). No demo/mock fallback is used. |

---

## Garmin Personal API Endpoints Used

All requests run strictly server-side from Convex actions (`convex/garmin.ts`):

- **Token exchange (API Key → 24h JWT Bearer token)**: `POST /personalapitoken-service/personal-api/personal-api-key/token` (`Authorization: ApiKey <key>`, returns plain-text JWT; auto-refreshed when `< 1 hour` remains or on HTTP `401`)
- **Account verification**: `GET /userprofile-service/userprofile/settings`
- **Daily summaries V2** (steps, calories, resting/min/max HR, stress, Body Battery, respiration, SpO2): `GET /usersummary-service/v2/dailysummaries?startDate={YYYY-MM-DD}&endDate={YYYY-MM-DD}`
- **HRV daily summaries**: `GET /hrv-service/hrv/daily/{startDate}/{endDate}`
- **Sleep summaries**: `GET /sleep-service/sleep/dailySleepSummariesByDate?startDate={startDate}&endDate={endDate}` + `GET /sleep-service/sleep/dailySleep?date={today}`
- **SpO2 acclimation fallback**: `GET /wellness-service/wellness/daily/spo2acclimation/{YYYY-MM-DD}`

---

## Garmin Developer Portal Configuration (Multi-User OAuth 2.0 + Webhooks)

Replace `<deployment>` with your Convex deployment slug using the `.convex.site` host (not `.convex.cloud`).

### OAuth 2.0 PKCE App Settings

- **Authorization URL**: `https://connect.garmin.com/oauth2Confirm` (`code_challenge_method=S256`)
- **Token / Refresh URL**: `https://diauth.garmin.com/di-oauth2-service/oauth/token`
- **OAuth Redirect URI**:
  ```text
  https://<deployment>.convex.site/api/garmin/oauth/callback
  ```
- **OAuth Start URL**:
  ```text
  https://<deployment>.convex.site/api/garmin/oauth/start?userId=<userId>&returnTo=<frontendUrl>
  ```

### Health API Webhook Endpoints (`https://apis.garmin.com/tools/endpoints`)

Append `?token=<GARMIN_WEBHOOK_TOKEN>` when `GARMIN_WEBHOOK_TOKEN` is set:

- **Unified Webhook URL**: `https://<deployment>.convex.site/api/garmin/webhooks`
- **Explicit Aliases**: `/api/garmin/webhooks/push`, `/api/garmin/webhooks/ping`, `/api/garmin/webhooks/deregistration`, and per-summary prefix routes (`/dailies`, `/hrv`, `/stressDetails`, `/pulseOx`, `/respiration`, `/sleeps`)
- **Health check (`GET`)**: `https://<deployment>.convex.site/api/garmin/webhooks/health`
