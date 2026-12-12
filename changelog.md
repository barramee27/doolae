# Changelog (`changelog.md`)

## 2026-12-12 — Chiang Mai VR Walk Page (`Doolae-VR-Walk.html`)

### Added
- **Static VR Walk Experience (`public/doolae-vr-walk.html`)**: Added the self-contained WebGL 2 & WebXR `Doolae · เดินเที่ยวเชียงใหม่ VR` bundle verbatim in `public/` so Vite emits it at `dist/doolae-vr-walk.html` and `@convex-dev/static-hosting` serves it directly with its original strict CSP intact.
- **VR Walk Page & Navigation (`src/components/VrWalkPage.tsx`, `src/App.tsx`, `src/components/HeroStatusBanner.tsx`, `src/index.css`)**:
  - Added a dedicated **VR Walk** tab to the main navigation bar synced with `/vr-walk` (and `#vr-walk`) URL routing + browser history (`popstate`).
  - Embedded the Chiang Mai VR Walk (Ang Kaew Reservoir, Chiang Mai University, Wat Phra That Doi Suthep) with live outdoor AQI status pill, Theater Height toggle, Reload control, Open Full Tab standalone link, and landmark/WebXR controls cards.
  - Added a direct **Chiang Mai VR Walk** / **Take Smoke-Free VR Walk** quick-launch CTA to `HeroStatusBanner`.

---

## 2026-12-12 — Full Platform Upgrade: Account & Medical Record Onboarding, Live AQICN Forecasts/Search, Gemini Tool-Calling AI Coach & WHO PM2.5 Exposure (Merged with Production Garmin Personal API)

### Added
- **Create Account, Medical Record & AI Precision Context (`src/components/AccountSetupModal.tsx`, `convex/profile.ts`, `convex/schema.ts`, `convex/aiAgent.ts`, `convex/garminHelpers.ts`)**:
  - Added a 3-step onboarding & editor wizard (**1. Account & Basics**, **2. Medical Record**, **3. AI Precision Context**) plus **Sign In by Email** (`userProfiles.by_email` index + `api.profile.signInByEmail`) to restore saved accounts across sessions.
  - Captures user name, email, age, biological sex, conditions (`asthma`, `allergic_rhinitis`, `sensitive_lungs`, `copd`, `cardiovascular`, `pregnancy`, `sinusitis`, `migraine`), current medications/inhalers, allergies/triggers, smoking history, doctor's medical notes, emergency contact, fitness goals, daily commute/home routine, and custom AI Coach instructions.
  - Automatically elevates cardiopulmonary PM2.5 sensitivity in `computeUserContext` for age ≥ 65, age ≤ 12, COPD, and current smokers.
  - Injects the full account, medical record, and custom user instructions into Gemini's system prompt and Daily Briefings, and extends the `update_health_profile` tool so Gemini can update medical/routine fields directly from chat.
  - Added live **Account & Medical Record** summary cards in the top bar (`Name · Age`), AI Coach sidebar, and Health & Exposure tab.
- **Live AQICN / WAQI Upgrade (`convex/airQuality.ts`, `convex/crons.ts`, `src/components/UserContextAndAqiPanel.tsx`)**:
  - Extended `airQualityReadings` with wind speed, atmospheric pressure, and multi-day `forecastPm25`, `forecastPm10`, and `forecastO3` series (strictly requiring real `AQICN_TOKEN`).
  - Added `api.airQuality.searchStations` (`https://api.waqi.info/search/`) to search and compare nearby live monitoring stations, with Chiang Mai & Thailand quick presets (`Chiang Mai`, `City Hall CM`, `Yupparaj CM`, `Chiang Rai`, `Bangkok`, `Phuket`).
  - Added hourly cron (`refreshActiveUsersAqi`) to keep readings fresh for recently active users.
- **Gemini Tool-Calling AI Coach & Daily Briefings (`convex/aiAgent.ts`, `src/components/AiCoachPanel.tsx`, `src/components/AiBriefingCard.tsx`)**:
  - Added typed `GEMINI_API_KEY` and `GEMINI_MODEL` env vars (`gemini-3.5-flash-lite` default).
  - Implemented multi-step native Gemini function calling (`fetch_city_air_quality`, `search_local_stations`, `update_health_profile`, `log_symptom_checkin`) with `thoughtSignature` preservation and live tool-call audit pills in chat.
  - Added automatic bilingual **English / Thai (ภาษาไทย)** detection strictly matching the user's message language, plus 1-click **Briefing (EN)** and **สรุปภาษาไทย (TH)** structured 4-tile daily action plans (`dailyBriefings` table).
- **Health Profile, 1-Tap Symptom Check-ins & WHO PM2.5 Exposure Calculator (`convex/profile.ts`, `convex/garminHelpers.ts`, `src/components/HealthProfileAndExposurePanel.tsx`)**:
  - Added `userProfiles` and `symptomLogs` tables; updated `computeUserContext` to combine Garmin biometrics with health conditions, age, smoking status, recent 24h symptoms, and custom AQI ceilings.
  - Added EPA-2024 `pm25AqiToUgM3` and `computePm25Exposure` estimating effective 24h PM2.5 µg/m³, WHO guideline multiple, inhaled daily dose, mask/HEPA reduction %, and relative cigarette-equivalent load.
- **Consumer-First 4-Tab UI (`src/App.tsx`, `src/components/HeroStatusBanner.tsx`, `src/index.css`)**:
  - Reorganized the app into 4 tabs (`Overview`, `AI Coach`, `Health & Exposure`, `Garmin & Dev`) with a live verdict Hero Status Banner and top service status pills (`AQICN Live`, `Gemini AI Ready`, `Garmin Personal API / OAuth 2.0`), preserving zero mock/demo paths.

### Fixed during verification & merge
- Updated default Gemini model from deprecated `gemini-2.5-flash` to `gemini-3.5-flash-lite`.
- Normalized hyphenated city slugs (`chiang-mai` → `chiang mai`) and station IDs in `searchWaqiStations`.
- Hardened bilingual language detection in `buildSystemInstruction` so English prompts always receive English replies even when AQICN tool responses include Thai station names.
- Reconciled PR #2 production-only Garmin Personal API + OAuth 2.0 changes with PR #3 upgrades, ensuring zero mock/demo code remains.

---

## 2026-12-12 — Production-Only Garmin Personal API + Removal of All Mock/Demo Data (PR #2)

### Added
- **Garmin Connect Personal API integration (`convex/garminPersonalHelpers.ts`, `convex/garmin.ts`, `convex/garminData.ts`, `convex/crons.ts`)**: Server-side-only `garminPersonalKeys` table, `connectGarminPersonalApi`, `syncGarminPersonalNow`, and 30-minute `syncAllPersonalConnections` cron job.
- **Two-path production onboarding UI (`src/components/GarminOnboardingStep.tsx`)**: Side-by-side **Garmin Personal API Key** and **Garmin OAuth 2.0 PKCE + Webhooks** onboarding with clean `ConvexError` propagation.

### Removed
- Removed all mock/demo backend payloads, actions, schema literals, WAQI `"demo"` fallback, and demo UI controls.

---

## 2026-12-12 — Initial Garmin Health API Integration & AQICN Personalization (PR #1)

- Scaffolded Vite + React 19 + TypeScript + Convex + `@convex-dev/static-hosting`.
- Implemented Garmin Connect Developer Program OAuth 2.0 PKCE (`/api/garmin/oauth/start`, `/api/garmin/oauth/callback`), Push/Ping/Deregistration/Permissions webhooks (`/api/garmin/webhooks`), reactive `api.garminData.getUserContext`, and live AQICN (`https://aqicn.org/api`) personalized advisory.
