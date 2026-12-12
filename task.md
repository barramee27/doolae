# Task Tracker (`task.md`)

## Scope

Build the **Garmin Connect Health API integration** for **doolae** (Convex + Vite + React + TypeScript) and connect its `userContext` summary to live **AQICN (`https://aqicn.org/api`)** air-quality data. Out-of-scope items (purifier control, shopping agent, chat) remain excluded.

## Checklist

- [x] Inspect existing repo and read current Convex docs (Vite/React quickstart, schema, actions, HTTP actions, crons, typed env vars, `@convex-dev/static-hosting`)
- [x] Read current Garmin Connect Developer Program docs (OAuth 2.0 PKCE specification, Health API Push & Ping/Pull webhook model, Deregistration & User Permissions endpoints)
- [x] Read AQICN / WAQI JSON API docs (`https://aqicn.org/api`)
- [x] Scaffold Vite + React + TypeScript + Convex + `@convex-dev/static-hosting` with `deploy` script
- [x] Implement Convex schema and indexes for OAuth state, server-only tokens, connections, 6 Garmin wellness tables, webhook audit log, and AQICN readings
- [x] Implement Garmin OAuth 2.0 PKCE HTTP actions (`/api/garmin/oauth/start`, `/api/garmin/oauth/callback`) and server-side token exchange, refresh cron, and disconnect/registration deletion
- [x] Implement Garmin Push, Ping/Pull (HTTP 200 immediately + async scheduled pull), Deregistration, and User Permissions Change HTTP webhook actions
- [x] Implement automatic Demo Mode (when Garmin env vars are absent) that POSTs realistic Garmin Health API Push payloads through `/api/garmin/webhooks`
- [x] Implement `api.garminData.getUserContext` summarizing RHR, HRV trend, SpO2, respiration, stress, sleep, and cardiopulmonary sensitivity
- [x] Integrate live AQICN (`https://aqicn.org/api`) fetch action and personalized AQI advisory query
- [x] Build "Connect your Garmin" onboarding step, reactive Garmin metrics panel, user-context + AQICN advisory panel, and live webhook delivery log
- [x] Verify `npm run typecheck`, `npm run build`, anonymous Convex push (`CONVEX_AGENT_MODE=anonymous npx convex dev --once`), HTTP webhook smoke tests, and end-to-end browser verification
- [x] Complete `README.md`, `files.md`, `task.md`, `changelog.md` and open pull request

## Key Architectural Decisions

1. **Garmin OAuth 2.0 PKCE (not legacy OAuth 1.0a)**: Per Garmin's current Connect Developer Program specification (OAuth 1.0a retires Dec 31, 2026), implemented OAuth 2.0 with `S256` PKCE against `https://connect.garmin.com/oauth2Confirm` and `https://diauth.garmin.com/di-oauth2-service/oauth/token`, keyed by Garmin's persistent `/wellness-api/rest/user/id`. Both `GARMIN_CLIENT_ID`/`GARMIN_CLIENT_SECRET` and legacy `GARMIN_CONSUMER_KEY`/`GARMIN_CONSUMER_SECRET` env var names are accepted.
2. **Tokens strictly server-side**: OAuth access and refresh tokens live exclusively in `garminTokens` and are accessed only by `internalQuery`/`internalMutation`/`internalAction`.
3. **Static Hosting + `/api` HTTP prefix**: Mounted `@convex-dev/static-hosting` at `/` and moved app HTTP actions under `/api` via `defineApp({ httpPrefix: "/api" })` for fastest direct-storage static serving.
4. **Demo data through real webhook HTTP route**: `connectDemoAndSeed`, `simulateDemoWebhookSync`, and demo `disconnectGarmin` POST authentic Garmin JSON payloads directly to `${CONVEX_SITE_URL}/api/garmin/webhooks` so the demo exercises the exact ingestion path used in production.
5. **AQICN integration**: Server-side Convex action calls `https://api.waqi.info/feed/...` using `AQICN_TOKEN` when present, or WAQI's official `demo` token otherwise, preserving mandatory WAQI + EPA source attributions.

## Verification Results

- `CONVEX_AGENT_MODE=anonymous npx convex dev --once`: succeeded; all 11 tables, 22 indexes, and `staticHosting` component installed cleanly.
- `npm run typecheck` (`tsc -b --noEmit && tsc -p convex/tsconfig.json --noEmit`): passed with 0 errors.
- `npm run build`: passed cleanly (`dist/` bundle built in ~1.7s).
- HTTP smoke tests against local Convex site (`http://127.0.0.1:3211`):
  - `GET /api/garmin/webhooks/health` -> `200 OK`
  - `GET /api/garmin/oauth/start` (demo mode) -> `302` redirect with `garmin_status=demo_required`
  - `POST /api/garmin/webhooks` (Push) -> `200 OK`
  - `POST /api/garmin/webhooks/ping` (Ping) -> `200 OK` immediately with `pingsQueued: 1`
- End-to-end headless browser test (`http://127.0.0.1:5173`):
  - Zero console errors, zero warnings, zero failed network requests.
  - Verified Connect Demo Garmin (6 Push webhooks ingested, 5-day history populated across all 6 metric cards).
  - Verified Haze Strain Sync (real-time update to `Sensitivity: high`, `AQI > 50` threshold, red Personalized AQI Advisory against live AQICN reading of 76 US AQI).
  - Verified Disconnect (`deregistrations` webhook ingested, metrics hidden, user context reset cleanly to `Sensitivity: standard` / `AQI > 100`) and Reconnect.
