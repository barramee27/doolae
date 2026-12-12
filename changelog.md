# Changelog (`changelog.md`)

## 2026-12-12 — Garmin Health API Integration & AQICN Personalization

### Added
- **Project scaffold**: Initialized Vite + React 19 + TypeScript + Convex + `@convex-dev/static-hosting` (`npm run deploy`), configured `convex/convex.config.ts` with `httpPrefix: "/api"`, root static hosting, and typed optional Convex env vars.
- **Convex database schema (`convex/schema.ts`)**: Added indexed tables for `garminOAuthStates`, server-only `garminTokens`, `garminConnections`, `garminDailies`, `garminHrv`, `garminStress`, `garminPulseOx`, `garminRespiration`, `garminSleeps`, `garminWebhookEvents`, and `airQualityReadings`.
- **Garmin OAuth 2.0 PKCE (`convex/http.ts`, `convex/garmin.ts`, `convex/garminHelpers.ts`, `convex/crons.ts`)**:
  - `GET /api/garmin/oauth/start` generating `S256` PKCE challenge/verifier and single-use state.
  - `GET /api/garmin/oauth/callback` exchanging auth code at `https://diauth.garmin.com/di-oauth2-service/oauth/token`, fetching persistent Garmin API User ID & permissions, and storing tokens strictly server-side.
  - Scheduled crons for expired OAuth state cleanup (hourly at `:17`) and proactive refresh-token rotation (every 30 minutes).
  - Disconnect action revoking live Garmin registrations via `DELETE /wellness-api/rest/user/registration`.
- **Garmin Health API Webhook Ingestion (`convex/http.ts`, `convex/garminData.ts`, `convex/garmin.ts`)**:
  - Unified `POST /api/garmin/webhooks` plus `/push`, `/ping`, `/deregistration`, and per-summary-type prefix routes with optional `GARMIN_WEBHOOK_TOKEN` verification.
  - Supports Push summaries (`dailies`, `hrv`, `stressDetails`, `pulseOx`, `respiration`/`allDayRespiration`, `sleeps`), asynchronous Ping/Pull callbacks (immediate HTTP 200 + scheduled `pullPingCallback` action), `deregistrations`, and `userPermissionsChange`.
- **Automatic Demo Mode**: Activates automatically when Garmin credentials are unset; seeds 5 days of realistic Chiang Mai readings and supports "Recovered Sync" and "Haze Strain Sync" scenarios routed directly through `POST /api/garmin/webhooks`.
- **User Context & AQICN (`https://aqicn.org/api`) Personalization (`convex/garminData.ts`, `convex/airQuality.ts`)**:
  - `api.garminData.getUserContext` summarizing RHR, 7-day HRV trend, SpO2, respiration, stress, sleep, cardiopulmonary sensitivity (`standard` / `elevated` / `high`), and recommended AQI alert threshold.
  - `api.airQuality.refreshAirQuality` and `api.airQuality.getPersonalizedAdvisory` fetching live station data from `api.waqi.info/feed` (with `AQICN_TOKEN` or WAQI `demo` fallback + mandatory attributions) and combining it with Garmin physiology.
- **Frontend UI (`src/`)**:
  - Per-browser anonymous identity (`localStorage`) with reset control.
  - "Connect your Garmin" onboarding step, reactive 6-card Garmin metrics panel with 5-day HRV spark bars and sleep stage bar, User Context + Live AQICN Personalized Advisory panel, and live Webhook Deliveries log.
- **Documentation**: Populated `README.md`, `files.md`, `task.md`, and `changelog.md`.

### Fixed during verification
- Added inline SVG favicon in `index.html` to eliminate `/favicon.ico` 404 console error.
- Ensured `computeUserContext` and `GarminMetricsPanel` reset to standard sensitivity (`AQI > 100`) and disconnected empty state after a Garmin `deregistrations` webhook or manual disconnect rather than displaying stale pre-disconnect biometrics.
