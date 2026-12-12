# Changelog (`changelog.md`)

## 2026-12-12 — Full Platform Upgrade: Live AQICN, Gemini Tool-Calling AI Coach, Health Profile, WHO PM2.5 Exposure & Tabbed UI

### Added
- **Create Account, Medical Record & AI Precision Context (`src/components/AccountSetupModal.tsx`, `convex/profile.ts`, `convex/schema.ts`, `convex/aiAgent.ts`, `convex/garminHelpers.ts`)**:
  - Added a 3-step onboarding & editor wizard (**1. Account & Basics**, **2. Medical Record**, **3. AI Precision Context**) plus **Sign In by Email** (`userProfiles.by_email` index + `api.profile.signInByEmail`) to restore saved accounts across sessions.
  - Captures user name, email, age, biological sex, conditions (`asthma`, `allergic_rhinitis`, `sensitive_lungs`, `copd`, `cardiovascular`, `pregnancy`, `sinusitis`, `migraine`), current medications/inhalers, allergies/triggers, smoking history, doctor's medical notes, emergency contact, fitness goals, daily commute/home routine, and custom AI Coach instructions.
  - Automatically elevates cardiopulmonary PM2.5 sensitivity in `computeUserContext` for age ≥ 65, age ≤ 12, COPD, and current smokers.
  - Injects the full account, medical record, and custom user instructions into Gemini's system prompt and Daily Briefings, and extends the `update_health_profile` tool so Gemini can update medical/routine fields directly from chat.
  - Added live **Account & Medical Record** summary cards in the top bar (`Name · Age`), AI Coach sidebar, and Health & Exposure tab.
- **Live AQICN / WAQI Upgrade (`convex/airQuality.ts`, `convex/crons.ts`, `src/components/UserContextAndAqiPanel.tsx`)**:
  - Configured live `AQICN_TOKEN` in Convex environment variables.
  - Extended `airQualityReadings` with wind speed, atmospheric pressure, and multi-day `forecastPm25`, `forecastPm10`, and `forecastO3` series.
  - Added `api.airQuality.searchStations` (`https://api.waqi.info/search/`) to search and compare nearby live monitoring stations, with Chiang Mai & Thailand quick presets (`Chiang Mai`, `City Hall CM`, `Yupparaj CM`, `Chiang Rai`, `Bangkok`, `Phuket`).
  - Added hourly cron (`refreshActiveUsersAqi`) to keep readings fresh for recently active users.
- **Gemini Tool-Calling AI Coach & Daily Briefings (`convex/aiAgent.ts`, `src/components/AiCoachPanel.tsx`, `src/components/AiBriefingCard.tsx`)**:
  - Configured `GEMINI_API_KEY` and typed `GEMINI_MODEL` env vars (`gemini-3.5-flash-lite` default).
  - Implemented multi-step native Gemini function calling (`fetch_city_air_quality`, `search_local_stations`, `update_health_profile`, `log_symptom_checkin`) with `thoughtSignature` preservation and live tool-call audit pills in chat.
  - Added automatic bilingual **English / Thai (ภาษาไทย)** detection strictly matching the user's message language, plus 1-click **Briefing (EN)** and **สรุปภาษาไทย (TH)** structured 4-tile daily action plans (`dailyBriefings` table).
- **Health Profile, 1-Tap Symptom Check-ins & WHO PM2.5 Exposure Calculator (`convex/profile.ts`, `convex/garminHelpers.ts`, `src/components/HealthProfileAndExposurePanel.tsx`)**:
  - Added `userProfiles` and `symptomLogs` tables; updated `computeUserContext` to combine Garmin biometrics with respiratory/cardiovascular conditions, recent 24h symptoms, and custom AQI ceilings.
  - Added EPA-2024 `pm25AqiToUgM3` and `computePm25Exposure` estimating effective 24h PM2.5 µg/m³, WHO guideline multiple, inhaled daily dose, mask/HEPA reduction %, and relative cigarette-equivalent load.
- **Consumer-First Tabbed UI (`src/App.tsx`, `src/components/HeroStatusBanner.tsx`, `src/index.css`)**:
  - Reorganized the app into 4 clean tabs (`Overview`, `AI Coach`, `Health & Exposure`, `Garmin & Dev`) with a live verdict Hero Status Banner, top service status pills (`AQICN Live`, `Gemini AI Ready`, `Garmin Demo`), and persistent Demo Simulator strip.

### Fixed during verification
- Updated default Gemini model from deprecated `gemini-2.5-flash` (404 for new keys) to `gemini-3.5-flash-lite`.
- Normalized hyphenated city slugs (`chiang-mai` → `chiang mai`) and station IDs in `searchWaqiStations` so live station search reliably returns local Chiang Mai monitors.
- Hardened bilingual language detection in `buildSystemInstruction` so English prompts always receive English replies even when AQICN tool responses include Thai station names.
- Enhanced `AiCoachPanel` message renderer to format markdown headings (`###`) and italics (`*...*`) cleanly.

---

## 2026-12-12 — Garmin Health API Integration & AQICN Personalization

### Added
- **Project scaffold**: Initialized Vite + React 19 + TypeScript + Convex + `@convex-dev/static-hosting` (`npm run deploy`), configured `convex/convex.config.ts` with `httpPrefix: "/api"`, root static hosting, and typed optional Convex env vars.
- **Convex database schema (`convex/schema.ts`)**: Added indexed tables for `garminOAuthStates`, server-only `garminTokens`, `garminConnections`, `garminDailies`, `garminHrv`, `garminStress`, `garminPulseOx`, `garminRespiration`, `garminSleeps`, `garminWebhookEvents`, and `airQualityReadings`.
- **Garmin OAuth 2.0 PKCE & Webhooks (`convex/http.ts`, `convex/garmin.ts`, `convex/garminHelpers.ts`, `convex/crons.ts`)**: Implemented OAuth 2.0 `S256` PKCE flow, Push & Ping/Pull webhook ingestion, Deregistration & User Permissions handling, proactive token refresh cron, and automatic Demo Mode routed through `/api/garmin/webhooks`.
- **User Context & AQICN Personalization (`convex/garminData.ts`, `convex/airQuality.ts`)**: Initial `getUserContext` and live AQICN feed integration.
