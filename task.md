# Task Tracker (`task.md`)

## Scope

1. **PR #1 (Merged)**: Initial Garmin Connect Health API OAuth 2.0 PKCE + webhooks + AQICN personalization.
2. **PR #2 (Merged)**: Production-only **Garmin Connect Personal API** (`https://personal.connectapi.garmin.com`) + complete removal of all mock/demo data and strict `AQICN_TOKEN` enforcement.
3. **PR #3 (Current)**: Full platform upgrade cleanly integrated on top of production Garmin Personal API:
   - Live AQICN Chiang Mai presets, live station search, multi-day PM2.5 forecast chart, and hourly auto-refresh cron
   - Gemini AI Coach (`gemini-3.5-flash-lite`) with 4 live Convex-backed tools, strict automatic EN/TH bilingual switching, and EN/TH structured Daily Briefings
   - 3-step **Create Account, Medical Record & AI Precision Context** wizard (`AccountSetupModal.tsx`) + **Sign In by Email** recovery (`userProfiles.by_email`)
   - WHO 24h PM2.5 Exposure Calculator, Health Profile sensitivity rules (age, smoking, conditions, 24h symptoms), and consumer-first 4-tab UI

## Checklist

- [x] Configure live `AQICN_TOKEN` and `GEMINI_API_KEY` as Convex environment variables
- [x] Extend Convex schema (`airQualityReadings` forecasts/wind/pressure, `userProfiles` with medical/AI context & `by_email` index, `symptomLogs`, `agentMessages`, `dailyBriefings`) while preserving PR #2's production-only Garmin schema (`garminPersonalKeys`, `mode: "personal" | "oauth"`, `source: "garmin"`)
- [x] Upgrade `computeUserContext` with health profile conditions, age ≥ 65 / ≤ 12, smoking status, 24h symptoms, and custom AQI ceiling + EPA PM2.5 µg/m³ & WHO 24h exposure estimator
- [x] Implement `convex/profile.ts` (account/medical/AI context profile upsert, `signInByEmail`, and symptom check-in journal)
- [x] Upgrade `convex/airQuality.ts` with live WAQI station search, multi-day forecast parsing, PM2.5 exposure integration, hourly auto-refresh cron, and strict `AQICN_TOKEN` `ConvexError` validation
- [x] Implement `convex/aiAgent.ts` with `gemini-3.5-flash-lite`, 4 native tool-calling actions, full account/medical record grounding, automatic EN/TH language detection, and EN/TH Daily Briefings
- [x] Build 3-step `AccountSetupModal.tsx` wizard + 4-tab consumer UI (`HeroStatusBanner`, `AiBriefingCard`, `AiCoachPanel`, `HealthProfileAndExposurePanel`, `UserContextAndAqiPanel`, `App.tsx`)
- [x] Merge `origin/main` (PR #2) cleanly, resolve all conflicts, preserve zero mock/demo paths, and verify `npm run typecheck && npm run build` with 0 errors
- [x] Update `README.md`, `files.md`, `changelog.md`, and `task.md`

## Verification Results

- `npm run typecheck` (`tsc -b --noEmit && tsc -p convex/tsconfig.json --noEmit`): passed with 0 errors after merging `origin/main`.
- `npm run build`: passed cleanly (`dist/` built in 1.67s).
- End-to-end live browser verification:
  - Create Account 3-step wizard (`AI Precision: 100%`) + Sign In by Email recovery verified.
  - Gemini AI Coach personalized response citing exact name, age, medications/inhaler, HR cap, commute, live Chiang Mai AQI, and multi-tool calling (`update_health_profile`, `log_symptom_checkin`, `search_local_stations`) + automatic Thai switching verified.
  - Live Chiang Mai AQI + 10-station search + multi-day PM2.5 forecast + WHO 24h PM2.5 exposure calculator verified.
