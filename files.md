# Project File Map (`files.md`)

## Root Configuration & Documentation

- `package.json` / `package-lock.json` — Dependencies (`convex`, `@convex-dev/static-hosting`, `react`, `react-dom`, `lucide-react`, `vite`, `typescript`) and npm scripts (`dev`, `build`, `typecheck`, `convex:dev`, `convex:dev:anon`, `deploy`).
- `vite.config.ts` — Vite React config reading `STATIC_HOSTING_BASE_PATH` per `@convex-dev/static-hosting`.
- `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` — TypeScript project references for frontend and Vite config.
- `index.html` — SPA entry HTML with inline SVG favicon.
- `.gitignore` — Excludes `node_modules`, `dist`, `.convex`, `.env*`, and generated Convex bindings.
- `README.md` — Local real-Garmin setup (Personal API Key + AQICN token), production deploy, env vars, and Garmin Developer Portal OAuth/webhook URLs.
- `files.md` — This file inventory.
- `task.md` — Scope, checklist, architectural decisions, and verification record.
- `changelog.md` — Chronological log of changes across PRs.

## Convex Backend (`convex/`)

- `convex/tsconfig.json` — TypeScript configuration for Convex backend functions.
- `convex/convex.config.ts` — Mounts `@convex-dev/static-hosting` at `/`, namespaces app HTTP actions at `/api`, and declares typed optional env vars (`GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET`, `GARMIN_CONSUMER_KEY`, `GARMIN_CONSUMER_SECRET`, `GARMIN_WEBHOOK_TOKEN`, `GARMIN_PERSONAL_API_KEY`, `GARMIN_PERSONAL_API_BASE_URL`, `APP_URL`, `AQICN_TOKEN`).
- `convex/schema.ts` — Production-only Convex schema & indexes (zero demo/mock literals):
  - `garminOAuthStates` (pending PKCE state + `codeVerifier`)
  - `garminTokens` (server-side-only OAuth 2.0 access & refresh tokens)
  - `garminPersonalKeys` (server-side-only Personal API key & cached 24h JWT bearer token)
  - `garminConnections` (client-safe connection status & metadata; `mode: "personal" | "oauth"`)
  - `garminDailies`, `garminHrv`, `garminStress`, `garminPulseOx`, `garminRespiration`, `garminSleeps` (`source: "garmin"`)
  - `garminWebhookEvents` (audit log for `personal_pull`, `push`, `ping`, `deregistration`, and `permissions`)
  - `airQualityReadings` (live AQICN station feed snapshots)
- `convex/garminHelpers.ts` — Pure Web-Crypto PKCE helpers, credential resolution, Garmin Health API Push/Ping/Deregistration/Permissions payload parsers, and `computeUserContext` personalization summary logic.
- `convex/garminPersonalHelpers.ts` — Pure Garmin Personal API JWT decoder (`exp`/`sub`), local date-window calculator, and parsers for `DailySummaryV2`, HRV daily summaries, Sleep summaries, and SpO2 acclimation.
- `convex/garminData.ts` — Public reactive queries (`getIntegrationConfig`, `getGarminDashboard`, `getUserContext`) and internal server-only queries/mutations for OAuth states, OAuth tokens, Personal API keys, connections, idempotent summary upserts, deregistrations, permission changes, and ingestion event logging.
- `convex/garmin.ts` — Convex actions (`connectGarminPersonalApi`, `syncGarminPersonalNow`, `syncAllPersonalConnections`, `exchangeOAuthCode`, `refreshExpiringTokens`, `pullPingCallback`, `disconnectGarmin`) using `ConvexError` for clean user-facing error handling.
- `convex/airQuality.ts` — Strict real AQICN (`https://aqicn.org/api`) integration requiring `AQICN_TOKEN`: `refreshAirQuality` action, `saveAirQualityReading` internal mutation, and `getPersonalizedAdvisory` reactive query joining live AQI with Garmin `userContext`.
- `convex/http.ts` — Convex HTTP router mounted under `/api`: OAuth start/callback (`/garmin/oauth/start`, `/garmin/oauth/callback`), unified & explicit Garmin webhook routes (`/garmin/webhooks`, `/push`, `/ping`, `/deregistration`, `/garmin/webhooks/*`), and `/garmin/webhooks/health`.
- `convex/crons.ts` — Scheduled jobs for expired OAuth PKCE state cleanup (hourly at `:17`), proactive OAuth 2.0 token refresh (every 30 minutes), and automatic Garmin Personal API sync (every 30 minutes).

## React Frontend (`src/`)

- `src/main.tsx` — Mounts `ConvexProvider` + `ConvexReactClient` from `VITE_CONVEX_URL`.
- `src/vite-env.d.ts` — Vite client TypeScript definitions.
- `src/index.css` — Design system and responsive styles for two-path Garmin onboarding, metric cards, spark bars, AQI advisory, and sync audit table.
- `src/lib/userId.ts` — Per-browser anonymous user identity stored in `localStorage`.
- `src/App.tsx` — Main page shell wiring anonymous identity, `getIntegrationConfig`, and `getGarminDashboard`.
- `src/components/GarminOnboardingStep.tsx` — Production "Connect your Garmin" card offering direct Garmin Personal API Key connection (local & instant) alongside OAuth 2.0 PKCE, plus manual Sync Now and Disconnect controls.
- `src/components/GarminMetricsPanel.tsx` — Reactive 6-card Garmin metrics grid (Resting HR, Overnight HRV + 5-day bars, SpO2, Respiration, Stress & Body Battery, Sleep stages & Steps).
- `src/components/UserContextAndAqiPanel.tsx` — Displays `api.garminData.getUserContext` alongside real AQICN (`aqicn.org/api`) readings and personalized advisory (or `AQICN_TOKEN` configuration prompt when unset).
- `src/components/WebhookLogPanel.tsx` — Live-updating table of recent Garmin Personal API syncs and Push/Ping webhook deliveries plus expandable deployment endpoint URLs.
