# Project File Map (`files.md`)

## Chiang Mai

- `src/chiangmai/` contains the four-tab guest app, health rules, anonymous settings, family tools, map, walk, shopping demo and team opener.
- `public/data/` holds the supplied snapshot, six stations and 25 district boundaries. `public/doolae-sw.js` handles public assets and local notifications.
- `api/` and `server/` contain the Vercel handlers and server-only provider logic.
- `convex/chiangMaiPrefs.ts`, `convex/components/guestPrefs/` and `convex/coachPrivacy.ts` isolate anonymous sync and minimize external AI context.
- `tests/` covers measurement, consent, privacy, sponsor endpoints and rewards.

## Root Configuration & Documentation

- `package.json` / `package-lock.json` — Dependencies (`convex`, `@convex-dev/static-hosting`, `react`, `react-dom`, `lucide-react`, `vite`, `typescript`) and npm scripts (`dev`, `build`, `typecheck`, `convex:dev`, `convex:dev:anon`, `deploy`).
- `vite.config.ts` — Vite React config reading `STATIC_HOSTING_BASE_PATH` per `@convex-dev/static-hosting`.
- `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` — TypeScript project references for frontend and Vite config.
- `index.html` — SPA entry HTML with inline SVG favicon.
- `.gitignore` — Excludes `node_modules`, `dist`, `.convex`, `.env*`, and generated Convex bindings.
- `README.md` — Local setup (AQICN, Gemini, Garmin Personal API), production deploy, env vars, and Garmin Developer Portal OAuth/webhook URLs.
- `files.md` — This file inventory.
- `task.md` — Scope, checklist, architectural decisions, and verification record.
- `changelog.md` — Chronological log of changes across PRs.
- `AGENTS.md` / `CLAUDE.md` — Convex agent rules.

## Convex Backend (`convex/`)

- `convex/tsconfig.json` — TypeScript configuration for Convex backend functions.
- `convex/convex.config.ts` — Mounts `@convex-dev/static-hosting` at `/`, namespaces app HTTP actions at `/api`, and declares typed optional env vars (`GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET`, `GARMIN_CONSUMER_KEY`, `GARMIN_CONSUMER_SECRET`, `GARMIN_WEBHOOK_TOKEN`, `GARMIN_PERSONAL_API_KEY`, `GARMIN_PERSONAL_API_BASE_URL`, `APP_URL`, `AQICN_TOKEN`, `GEMINI_API_KEY`, `GEMINI_MODEL`).
- `convex/schema.ts` — Production-only Convex schema & indexes (zero demo/mock literals):
  - Garmin tables: `garminOAuthStates`, `garminTokens` (server-only), `garminPersonalKeys` (server-only), `garminConnections` (`mode: "personal" | "oauth"`), `garminDailies`, `garminHrv`, `garminStress`, `garminPulseOx`, `garminRespiration`, `garminSleeps`, `garminWebhookEvents`
  - Air quality: `airQualityReadings` (with wind, pressure, and daily `forecastPm25`/`forecastPm10`/`forecastO3` series)
  - Personalization & journal: `userProfiles` (indexed `by_user` and `by_email` with account, medical record, and AI context fields), `symptomLogs`
  - AI Coach: `agentMessages` (with `toolCalls` audit), `dailyBriefings`
- `convex/garminHelpers.ts` — Pure Web-Crypto PKCE helpers, credential resolution, Garmin Push/Ping/Deregistration/Permissions payload parsers, `computeUserContext` (integrating biometrics + health profile + age/smoking + recent symptoms + custom AQI ceiling), `pm25AqiToUgM3` (EPA 2024 breakpoints), and `computePm25Exposure` (WHO 24h guideline dose estimator).
- `convex/garminPersonalHelpers.ts` — Pure Garmin Personal API JWT decoder (`exp`/`sub`), local date-window calculator, and parsers for `DailySummaryV2`, HRV daily summaries, Sleep summaries, and SpO2 acclimation.
- `convex/garminData.ts` — Public reactive queries (`getIntegrationConfig` including `geminiConfigured`/`geminiModel`, `getGarminDashboard`, `getUserContext`) and internal server-only queries/mutations for OAuth states, tokens, Personal API keys, connections, idempotent summary upserts, and webhook ingestion logging.
- `convex/garmin.ts` — Convex actions (`connectGarminPersonalApi`, `syncGarminPersonalNow`, `syncAllPersonalConnections`, `exchangeOAuthCode`, `refreshExpiringTokens`, `pullPingCallback`, `disconnectGarmin`) using `ConvexError`.
- `convex/profile.ts` — Account, medical record & AI context queries/mutations (`getProfileAndSymptoms`, `upsertProfile`, `upsertProfileInternal`, `signInByEmail`) and 1-tap symptom check-in logger (`logSymptom`, `logSymptomInternal`, `deleteSymptom`).
- `convex/airQuality.ts` — Strict real AQICN/WAQI integration requiring `AQICN_TOKEN`: `fetchWaqiFeed`, `searchWaqiStations`, `searchStations`, `refreshAirQuality`, `refreshActiveUsersAqi`, and `getPersonalizedAdvisory` with forecast extraction and WHO PM2.5 exposure calculation.
- `convex/aiAgent.ts` — Gemini AI Coach & Daily Briefing backend (`getAgentState`, `getFullAgentContext`, `sendMessage`, `clearConversation`, `runAgentTurn`, `generateDailyBriefing`) featuring a 4-step native tool-calling loop (`fetch_city_air_quality`, `search_local_stations`, `update_health_profile`, `log_symptom_checkin`), full account/medical record grounding, `thoughtSignature` preservation, and strict automatic EN/TH language matching.
- `convex/http.ts` — Convex HTTP router mounted under `/api` for Garmin OAuth and webhooks.
- `convex/crons.ts` — Scheduled jobs for expired OAuth state cleanup (hourly at `:17`), proactive Garmin OAuth token refresh (every 30m), automatic Garmin Personal API sync (every 30m), and live AQICN refresh for recently active users (hourly at `:05`).

## React Frontend (`src/`)

- `src/main.tsx` — Mounts the guest app and lazily loads the Garmin dashboard when configured.
- `src/vite-env.d.ts` — Vite client TypeScript definitions.
- `src/index.css` — Responsive design system for tabbed navigation, hero status banner, AI briefing grid, AI coach chat & tool-call badges, 3-step account/medical wizard modal, station search, forecast spark bars, PM2.5 exposure calculator, two-path Garmin onboarding, and sync/webhook tables.
- `src/lib/userId.ts` — Per-browser user identity helpers (`getOrCreateUserId`, `setStoredUserId`, `resetAnonymousUserId`) stored in `localStorage`.
- `src/App.tsx` — Consumer-first 4-tab application shell (`Overview`, `AI Coach`, `Health & Exposure`, `Garmin & Dev`), live service status pills, top-bar Account profile pill, and auto-triggered `AccountSetupModal` for new users.
- `src/components/AccountSetupModal.tsx` — 3-step Create/Edit Account, Medical Record & AI Precision Context wizard with live AI readiness score, preview, and Sign In by Email recovery.
- `src/components/HeroStatusBanner.tsx` — Top-of-page personalized air-quality verdict card with live AQI orb, sensitivity limit, WHO multiple, Garmin recovery snapshot, and direct AI Coach CTA.
- `src/components/AiBriefingCard.tsx` — Structured 4-tile Gemini Daily Action Plan (`Best Window`, `Mask Advice`, `Workout Plan`, `Indoor Protection`) with 1-click English & Thai generation.
- `src/components/AiCoachPanel.tsx` — Interactive Gemini tool-calling chat UI with starter prompt chips, inline tool-execution badges, clean markdown formatting, and live grounded context sidebar (Station, Garmin, Account & Medical Record).
- `src/components/HealthProfileAndExposurePanel.tsx` — Interactive WHO 24h PM2.5 Exposure & Protection Calculator, saved Account & Medical Record summary card, Health Profile toggles, and 1-tap Symptom Check-in journal.
- `src/components/UserContextAndAqiPanel.tsx` — Chiang Mai & Thailand quick station presets, live AQICN station search & switch panel, multi-day PM2.5 forecast chart, weather chips, and Garmin/Profile context breakdown.
- `src/components/GarminMetricsPanel.tsx` — Reactive 6-card Garmin metrics grid (Resting HR, Overnight HRV + 5-day bars, SpO2, Respiration, Stress & Body Battery, Sleep stages & Steps).
- `src/components/GarminOnboardingStep.tsx` — Production "Connect your Garmin" card offering direct Garmin Personal API Key connection alongside OAuth 2.0 PKCE, plus manual Sync Now and Disconnect controls.
- `src/components/WebhookLogPanel.tsx` — Live-updating table of recent Garmin Personal API syncs and Push/Ping webhook deliveries plus expandable deployment endpoint URLs.
