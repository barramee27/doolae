# Project File Map (`files.md`)

## Root Configuration & Documentation

- `package.json` / `package-lock.json` — Dependencies (`convex`, `@convex-dev/static-hosting`, `react`, `react-dom`, `lucide-react`, `vite`, `typescript`) and npm scripts (`dev`, `build`, `typecheck`, `convex:dev`, `convex:dev:anon`, `deploy`).
- `vite.config.ts` — Vite React config reading `STATIC_HOSTING_BASE_PATH` per `@convex-dev/static-hosting` docs.
- `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json` — TypeScript project references for frontend and Vite config.
- `index.html` — SPA entry HTML with inline SVG favicon.
- `.gitignore` — Excludes `node_modules`, `dist`, `.convex`, `.env*`, and generated Convex bindings.
- `README.md` — Setup, Convex env vars (`AQICN_TOKEN`, `GEMINI_API_KEY`, Garmin OAuth/webhooks), deploy command, and feature overview.
- `files.md` — This file inventory.
- `task.md` — Current scope, checklist, architectural notes, and verification record.
- `changelog.md` — Chronological log of changes.
- `AGENTS.md` / `CLAUDE.md` — Convex agent rules.

## Convex Backend (`convex/`)

- `convex/tsconfig.json` — TypeScript configuration for Convex backend functions.
- `convex/convex.config.ts` — Mounts `@convex-dev/static-hosting` at `/`, namespaces app HTTP actions at `/api`, and declares typed optional env vars (`GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET`, `GARMIN_CONSUMER_KEY`, `GARMIN_CONSUMER_SECRET`, `GARMIN_WEBHOOK_TOKEN`, `APP_URL`, `AQICN_TOKEN`, `GEMINI_API_KEY`, `GEMINI_MODEL`).
- `convex/schema.ts` — Indexed Convex schema covering:
  - Garmin tables: `garminOAuthStates`, `garminTokens` (server-only), `garminConnections`, `garminDailies`, `garminHrv`, `garminStress`, `garminPulseOx`, `garminRespiration`, `garminSleeps`, `garminWebhookEvents`
  - Air quality: `airQualityReadings` (with wind, pressure, and daily `forecastPm25`/`forecastPm10`/`forecastO3` series)
  - Personalization & journal: `userProfiles`, `symptomLogs`
  - AI Coach: `agentMessages` (with `toolCalls` audit), `dailyBriefings`
- `convex/garminHelpers.ts` — Pure Web-Crypto PKCE helpers, credential resolution, Garmin Push/Ping/Deregistration/Permissions payload parsers, `computeUserContext` (integrating biometrics + health profile + recent symptoms + custom AQI ceiling), `pm25AqiToUgM3` (EPA 2024 breakpoints), `computePm25Exposure` (WHO 24h guideline dose estimator), and authentic demo Push webhook generators.
- `convex/garminData.ts` — Public reactive queries (`getIntegrationConfig` including `geminiConfigured`/`geminiModel`, `getGarminDashboard`, `getUserContext`) and internal server-only OAuth/token/webhook mutations.
- `convex/garmin.ts` — Garmin OAuth exchange, proactive token refresh, Ping/Pull callback ingestion, Demo Mode seeding/simulation, and disconnect/registration deletion.
- `convex/profile.ts` — User health profile queries/mutations (`getProfileAndSymptoms`, `upsertProfile`, `upsertProfileInternal`) and 1-tap symptom check-in logger (`logSymptom`, `logSymptomInternal`, `deleteSymptom`) with live AQI & Garmin vitals snapshot.
- `convex/airQuality.ts` — Live AQICN/WAQI integration (`fetchWaqiFeed`, `searchWaqiStations`, `searchStations`, `refreshAirQuality`, `refreshActiveUsersAqi`, `getPersonalizedAdvisory`) with forecast extraction, PM2.5 exposure calculation, and personalized advisories.
- `convex/aiAgent.ts` — Gemini AI Coach & Daily Briefing backend (`getAgentState`, `getFullAgentContext`, `sendMessage`, `clearConversation`, `runAgentTurn`, `generateDailyBriefing`) featuring a 4-step native tool-calling loop (`fetch_city_air_quality`, `search_local_stations`, `update_health_profile`, `log_symptom_checkin`), `thoughtSignature` preservation, and strict automatic EN/TH language matching.
- `convex/http.ts` — Convex HTTP router under `/api` for Garmin OAuth and webhooks.
- `convex/crons.ts` — Scheduled jobs for expired OAuth state cleanup (hourly at `:17`), proactive Garmin token refresh (every 30m), and live AQICN refresh for recently active users (hourly at `:05`).

## React Frontend (`src/`)

- `src/main.tsx` — Mounts `ConvexProvider` + `ConvexReactClient` from `VITE_CONVEX_URL`.
- `src/vite-env.d.ts` — Vite client TypeScript definitions.
- `src/index.css` — Responsive design system for tabbed navigation, hero status banner, AI briefing grid, AI coach chat & tool-call badges, station search, forecast spark bars, PM2.5 exposure calculator, profile toggles, and developer panels.
- `src/lib/userId.ts` — Per-browser anonymous user identity stored in `localStorage`.
- `src/App.tsx` — Consumer-first 4-tab application shell (`Overview`, `AI Coach`, `Health & Exposure`, `Garmin & Dev`), live service status pills, and persistent Garmin Demo Simulator bar.
- `src/components/AccountSetupModal.tsx` — 3-step Create/Edit Account, Medical Record & AI Precision Context wizard with live AI readiness score, preview, and Sign In by Email recovery.
- `src/components/HeroStatusBanner.tsx` — Top-of-page personalized air-quality verdict card with live AQI orb, sensitivity limit, WHO multiple, Garmin recovery snapshot, and direct AI Coach CTA.
- `src/components/AiBriefingCard.tsx` — Structured 4-tile Gemini Daily Action Plan (`Best Window`, `Mask Advice`, `Workout Plan`, `Indoor Protection`) with 1-click English & Thai generation.
- `src/components/AiCoachPanel.tsx` — Interactive Gemini tool-calling chat UI with starter prompt chips, inline tool-execution badges, clean markdown formatting, and live grounded context sidebar.
- `src/components/HealthProfileAndExposurePanel.tsx` — Interactive WHO 24h PM2.5 Exposure & Protection Calculator, Health Profile & Threshold toggles, and 1-tap Symptom Check-in journal.
- `src/components/UserContextAndAqiPanel.tsx` — Chiang Mai & Thailand quick station presets, live AQICN station search & switch panel, multi-day PM2.5 forecast chart, weather chips, and Garmin/Profile context breakdown.
- `src/components/GarminMetricsPanel.tsx` — Reactive 6-card Garmin metrics grid (Resting HR, Overnight HRV + 5-day bars, SpO2, Respiration, Stress & Body Battery, Sleep stages & Steps).
- `src/components/GarminOnboardingStep.tsx` — "Connect your Garmin" onboarding card (Live OAuth 2.0 PKCE + Automatic Demo Mode, sync scenarios, Disconnect).
- `src/components/WebhookLogPanel.tsx` — Live-updating table of recent Garmin webhook deliveries and deployment endpoint URL reference.
