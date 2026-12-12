# doolae — Personal Air-Quality AI Assistant (Garmin + Live AQICN + Gemini)

**doolae** (ดูแล) is a personal air-quality and wearable-health AI assistant built for Chiang Mai and beyond. It combines:

- **Live Air Quality (`AQICN / WAQI API`)**: Real-time station feeds (`chiang-mai`, Chiang Mai City Hall, Yupparaj, Chiang Rai, Bangkok, Phuket, GPS, or any global station), live neighborhood station search & comparison, multi-day PM2.5 forecast chart, and hourly auto-refresh cron.
- **Gemini Tool-Calling AI Coach (`gemini-3.5-flash-lite`)**: Conversational bilingual assistant (auto-detects **English** & **ภาษาไทย**) grounded in your live AQICN reading, PM2.5 forecast, Garmin biometrics, health profile, and symptom check-ins — with native tool calling (`fetch_city_air_quality`, `search_local_stations`, `update_health_profile`, `log_symptom_checkin`) and structured **AI Daily Briefings** (EN & TH).
- **Garmin Connect Health API Integration**: OAuth 2.0 PKCE (`S256`), Push & Ping/Pull webhook ingestion, automatic Demo Mode routed through the real `/api/garmin/webhooks` endpoint, and reactive `userContext` cardiopulmonary sensitivity scoring.
- **Health Profile, 1-Tap Symptom Check-ins & WHO PM2.5 Exposure Calculator**: Combines conditions (`asthma`, `allergic_rhinitis`, `sensitive_airways`, `cardiovascular`, `pregnancy`), mask filtration (`N95`, `KF94`, `surgical`), home HEPA air purifier, and outdoor minutes to compute effective 24h PM2.5 exposure vs. the WHO 15 µg/m³ guideline.

## Stack

- **Backend**: [Convex](https://docs.convex.dev/) (indexed schema, reactive queries, mutations, internal actions, HTTP actions, cron jobs, typed `env`)
- **Frontend**: Vite + React 19 + TypeScript
- **Hosting**: `@convex-dev/static-hosting` mounted at `/`, with app HTTP actions namespaced under `/api` (`defineApp({ httpPrefix: "/api" })`)
- **AI Agent**: Google Gemini API (`generativelanguage.googleapis.com/v1beta`, default model `gemini-3.5-flash-lite` with native function calling)
- **Air Quality API**: [AQICN / World Air Quality Index JSON API](https://aqicn.org/api/) (`https://api.waqi.info/feed/...` and `/search/`)
- **Wearable API**: Garmin Connect Developer Program — Health API (OAuth 2.0 PKCE, Push & Ping/Pull webhooks, Deregistration & User Permissions webhooks)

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

### 3. Configure Live AQICN & Gemini API Keys

Set your API keys securely as Convex environment variables (never hardcoded in source):

```bash
CONVEX_AGENT_MODE=anonymous npx convex env set AQICN_TOKEN 'your-waqi-api-token'
CONVEX_AGENT_MODE=anonymous npx convex env set GEMINI_API_KEY 'your-gemini-api-key'
# Optional model override (defaults to gemini-3.5-flash-lite):
# CONVEX_AGENT_MODE=anonymous npx convex env set GEMINI_MODEL 'gemini-3.5-flash-lite'
```

### 4. Start the Vite frontend

In Terminal 2:

```bash
npm run dev
```

Open `http://localhost:5173`. Without Garmin OAuth env vars set, the app automatically runs in **Garmin Demo Mode** and sends realistic multi-day Garmin Push JSON payloads through the real `POST /api/garmin/webhooks` HTTP ingestion endpoint.

### 5. Typecheck and production build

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

`npm run deploy` executes `npx @convex-dev/static-hosting deploy`, building `dist/` with your production `VITE_CONVEX_URL`, deploying `convex/`, and uploading static frontend assets to Convex storage.

---

## Convex Environment Variables

Set these per deployment via the Convex Dashboard or CLI (`npx convex env set NAME 'value'`):

| Variable | Required? | Purpose |
| --- | --- | --- |
| `AQICN_TOKEN` | Recommended | Live token from [aqicn.org/data-platform/token](https://aqicn.org/data-platform/token/). Enables live global & Chiang Mai station feeds, forecasts, and station search. |
| `GEMINI_API_KEY` | Recommended | Google AI Studio / Gemini API key enabling the tool-calling AI Coach and structured Daily Briefings (EN & TH). |
| `GEMINI_MODEL` | Optional | Gemini model override (defaults to `gemini-3.5-flash-lite`). |
| `GARMIN_CLIENT_ID` | Optional (enables Live OAuth) | Garmin OAuth 2.0 Client ID (alias: `GARMIN_CONSUMER_KEY` accepted). If absent, automatic Demo Mode is enabled. |
| `GARMIN_CLIENT_SECRET` | Optional (enables Live OAuth) | Garmin OAuth 2.0 Client Secret (alias: `GARMIN_CONSUMER_SECRET` accepted). Stored server-side only. |
| `GARMIN_WEBHOOK_TOKEN` | Recommended in prod | Shared secret verified on incoming Garmin webhook calls via `?token=<value>` query parameter or `X-Garmin-Webhook-Token` header. |
| `APP_URL` | Optional | Fallback frontend URL to redirect to after OAuth callback. |

---

## Garmin Developer Portal Configuration

Replace `<deployment>` with your Convex deployment slug (using `.convex.site`, **not** `.convex.cloud`). All Garmin routes live under `/api/garmin/...`.

### 1. OAuth 2.0 PKCE App Settings

- **Authorization URL**: `https://connect.garmin.com/oauth2Confirm` (`code_challenge_method=S256`)
- **Token / Refresh URL**: `https://diauth.garmin.com/di-oauth2-service/oauth/token`
- **OAuth Redirect URI**: `https://<deployment>.convex.site/api/garmin/oauth/callback`
- **OAuth Start URL**: `https://<deployment>.convex.site/api/garmin/oauth/start?userId=<userId>&returnTo=<frontendUrl>`

### 2. Health API Webhook Endpoints

- **Unified Webhook URL (recommended)**:
  `https://<deployment>.convex.site/api/garmin/webhooks?token=<GARMIN_WEBHOOK_TOKEN>`
- **Explicit Route Aliases**:
  - Push: `/api/garmin/webhooks/push`
  - Ping/Pull: `/api/garmin/webhooks/ping`
  - Deregistrations: `/api/garmin/webhooks/deregistration`
  - Per-type prefix routes: `/api/garmin/webhooks/dailies`, `/hrv`, `/stressDetails`, `/pulseOx`, `/respiration`, `/sleeps`
  - Liveness check (`GET`): `/api/garmin/webhooks/health`

---

## Capabilities Summary

| Capability | Implementation |
| --- | --- |
| **Live AQICN Air Quality & Forecasts** | Live server-side fetches to `api.waqi.info/feed` + `/search/`, Chiang Mai presets (`chiang-mai`, `@6817` City Hall, `@6818` Yupparaj, `chiang-rai`, `bangkok`, `phuket`), GPS lookup, multi-day PM2.5 forecast chart, and hourly auto-refresh cron. |
| **Gemini AI Coach & Daily Briefing** | Server-side Convex actions calling `gemini-3.5-flash-lite` with full live user snapshot + 4 native Convex-backed tools (`fetch_city_air_quality`, `search_local_stations`, `update_health_profile`, `log_symptom_checkin`), automatic EN/TH language matching, and 4-tile structured briefings. |
| **Health Profile & WHO PM2.5 Exposure** | Persisted user profile (conditions, mask, HEPA purifier, outdoor minutes, custom AQI ceiling), 1-tap symptom journal tagged with AQI & Garmin vitals, and real-time EPA-breakpoint PM2.5 dose estimator vs. WHO 24h limit. |
| **Garmin Health API** | Full OAuth 2.0 PKCE + Push/Ping/Deregistration webhooks + automatic Demo Mode routed through `/api/garmin/webhooks`. |
