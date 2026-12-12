# doolae — Garmin Health Integration & Personalized Air Quality

**doolae** is a personal air-quality assistant built for the Grok Bot hackathon in Chiang Mai. This repository implements the **Garmin Connect Health API integration** (OAuth 2.0 PKCE + Push/Ping webhook ingestion + automatic demo mode + reactive user context summary) paired with live **AQICN (`https://aqicn.org/api`)** air-quality readings for personalized air-quality advisories.

## Stack

- **Backend**: [Convex](https://docs.convex.dev/) (schema, queries, mutations, actions, HTTP actions, cron jobs, typed `env`)
- **Frontend**: Vite + React 19 + TypeScript
- **Hosting**: `@convex-dev/static-hosting` mounted at `/`, with app HTTP actions namespaced under `/api` (`defineApp({ httpPrefix: "/api" })`)
- **Wearable API**: Garmin Connect Developer Program — Health API (OAuth 2.0 with PKCE `S256`, Push & Ping/Pull webhooks, Deregistration & User Permissions webhooks)
- **Air Quality API**: [AQICN / World Air Quality Index JSON API](https://aqicn.org/api/) (`https://api.waqi.info/feed/...`)

---

## Local Development (No Convex Login Required)

### 1. Install dependencies

```bash
npm install
```

### 2. Start the anonymous local Convex backend

Run a one-shot push (generates `convex/_generated/*` and `.env.local`):

```bash
CONVEX_AGENT_MODE=anonymous npx convex dev --once
```

Or keep the local Convex dev server running continuously in Terminal 1:

```bash
CONVEX_AGENT_MODE=anonymous npx convex dev
```

This runs the Convex client endpoint at `http://127.0.0.1:3210` and the Convex HTTP actions endpoint at `http://127.0.0.1:3211`.

### 3. Start the Vite frontend

In Terminal 2:

```bash
npm run dev
```

Open `http://localhost:5173`. Without Garmin env vars set, the app automatically runs in **Demo Mode** and sends realistic multi-day Garmin Push JSON payloads through the real `POST /api/garmin/webhooks` HTTP ingestion endpoint.

### 4. Typecheck and production build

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

`npm run deploy` executes `npx @convex-dev/static-hosting deploy`, which:
1. Builds `dist/` with your production `VITE_CONVEX_URL`
2. Deploys the Convex backend (`convex/`)
3. Uploads the static frontend assets to Convex storage so your app is served at `https://<your-deployment>.convex.site/` alongside your HTTP actions at `https://<your-deployment>.convex.site/api/...`

---

## Convex Environment Variables

Set these per deployment via the Convex Dashboard or CLI (`npx convex env set NAME 'value'`):

| Variable | Required? | Purpose |
| --- | --- | --- |
| `GARMIN_CLIENT_ID` | Optional (enables Live OAuth) | Garmin OAuth 2.0 Client ID (alias: `GARMIN_CONSUMER_KEY` is also accepted as fallback). If absent, automatic Demo Mode is enabled. |
| `GARMIN_CLIENT_SECRET` | Optional (enables Live OAuth) | Garmin OAuth 2.0 Client Secret (alias: `GARMIN_CONSUMER_SECRET` is also accepted as fallback). Stored server-side only. |
| `GARMIN_WEBHOOK_TOKEN` | Recommended in prod | Shared secret verified on incoming Garmin webhook calls via `?token=<value>` query parameter or `X-Garmin-Webhook-Token` header. |
| `APP_URL` | Optional | Fallback frontend URL to redirect to after OAuth callback (defaults to `CONVEX_SITE_URL` or the `returnTo` URL passed on OAuth start). |
| `AQICN_TOKEN` | Optional (recommended) | Free API token from [aqicn.org/data-platform/token](https://aqicn.org/data-platform/token/). If unset, uses WAQI's official `demo` token (which WAQI pins to Shanghai). |

Example CLI setup on a cloud deployment:

```bash
npx convex env set GARMIN_CLIENT_ID 'your-garmin-client-id'
npx convex env set GARMIN_CLIENT_SECRET 'your-garmin-client-secret'
npx convex env set GARMIN_WEBHOOK_TOKEN "$(openssl rand -hex 24)"
npx convex env set AQICN_TOKEN 'your-waqi-api-token'
```

---

## Garmin Developer Portal Configuration

Replace `<deployment>` with your Convex deployment slug (found in the Convex Dashboard under **Settings → URL and Deploy Key**, using the `.convex.site` host — **not** `.convex.cloud`).

Because `convex/convex.config.ts` mounts `@convex-dev/static-hosting` at `/` and sets `httpPrefix: "/api"` for app HTTP actions, all Garmin routes live under `/api/garmin/...`.

### 1. OAuth 2.0 PKCE App Settings

- **Authorization URL (used by backend)**: `https://connect.garmin.com/oauth2Confirm` (`code_challenge_method=S256`)
- **Token / Refresh URL (used by backend)**: `https://diauth.garmin.com/di-oauth2-service/oauth/token`
- **OAuth Redirect URI (register in Garmin Developer Portal)**:
  ```text
  https://<deployment>.convex.site/api/garmin/oauth/callback
  ```
- **OAuth Start URL (used by frontend)**:
  ```text
  https://<deployment>.convex.site/api/garmin/oauth/start?userId=<userId>&returnTo=<frontendUrl>
  ```

### 2. Health API Webhook Endpoints (`https://apis.garmin.com/tools/endpoints`)

Garmin allows pointing all enabled Health API summary feeds (Starter Push or Enterprise Ping/Pull), Deregistrations, and User Permissions Change to a single unified endpoint — or to explicit routes. If you set `GARMIN_WEBHOOK_TOKEN`, append `?token=<GARMIN_WEBHOOK_TOKEN>` to each URL.

- **Unified Webhook URL (recommended for all enabled data types)**:
  ```text
  https://<deployment>.convex.site/api/garmin/webhooks?token=<GARMIN_WEBHOOK_TOKEN>
  ```
- **Explicit / Optional Route Aliases**:
  - Push: `https://<deployment>.convex.site/api/garmin/webhooks/push?token=<GARMIN_WEBHOOK_TOKEN>`
  - Ping/Pull: `https://<deployment>.convex.site/api/garmin/webhooks/ping?token=<GARMIN_WEBHOOK_TOKEN>`
  - Deregistrations: `https://<deployment>.convex.site/api/garmin/webhooks/deregistration?token=<GARMIN_WEBHOOK_TOKEN>`
  - Per-type prefix routes also supported: `/api/garmin/webhooks/dailies`, `/hrv`, `/stressDetails`, `/pulseOx`, `/respiration`, `/sleeps`
  - Liveness check (`GET`): `https://<deployment>.convex.site/api/garmin/webhooks/health`

**Enable these Health API feeds in the Garmin Portal**:
- Daily Summaries (`dailies`)
- HRV Summaries (`hrv`)
- Stress Details (`stressDetails`)
- Pulse Ox (`pulseOx`)
- Respiration (`respiration` / `allDayRespiration`)
- Sleep Summaries (`sleeps`)
- Deregistrations (`deregistrations`)
- User Permissions Change (`userPermissionsChange`)

---

## Real vs. Demo Behavior

| Capability | Real (Live Mode) | Demo Mode (Automatic when Garmin env vars are absent) |
| --- | --- | --- |
| **Garmin OAuth 2.0 PKCE** | Real 302 redirect to `connect.garmin.com/oauth2Confirm` with S256 PKCE, server-side token exchange at `diauth.garmin.com`, `/wellness-api/rest/user/id` + `/user/permissions` fetch, server-only `garminTokens` storage, scheduled refresh token rotation (`crons.ts`), and `DELETE /user/registration` on disconnect. | Creates a demo connection (`demo-garmin-...`) without redirecting to Garmin. |
| **Garmin Webhook Ingestion** | Real `POST /api/garmin/webhooks` handling Push summaries directly, Ping callbacks asynchronously (HTTP 200 immediately + scheduled `pullPingCallback` action with Bearer auth & host allowlist), `deregistrations`, and `userPermissionsChange`. | Uses the **exact same** `POST /api/garmin/webhooks` HTTP endpoint with authentic Garmin Health API Push JSON payloads (`dailies`, `hrv`, `stressDetails`, `pulseOx`, `allDayRespiration`, `sleeps`, and `deregistrations`). |
| **User Context Summary** | Real reactive Convex query (`api.garminData.getUserContext`) computing RHR baseline, 7-day HRV trend, SpO2, respiration, stress, sleep, and cardiopulmonary sensitivity / AQI threshold. | Identical code path. |
| **AQICN Air Quality** | Real server-side HTTP fetch to `https://api.waqi.info/feed/{city|geo}/?token=<AQICN_TOKEN>` with mandatory WAQI & originating EPA attribution. | Real live HTTP fetch to `https://api.waqi.info/feed/shanghai/?token=demo` until `AQICN_TOKEN` is set. |
