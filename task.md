# Task Tracker (`task.md`)

## Scope

1. **Phase 1 (Complete)**: Garmin Connect Health API integration (OAuth 2.0 PKCE + Push/Ping webhooks + automatic Demo Mode + reactive `userContext`) paired with AQICN air-quality readings.
2. **Phase 2 (Complete)**: Full platform upgrade with live AQICN API token (Chiang Mai presets, live station search, multi-day PM2.5 forecast, hourly cron), Gemini AI Coach (`gemini-3.5-flash-lite`) with 4 native Convex-backed tools and bilingual EN/TH structured daily briefings, Health Profile & 1-Tap Symptom Check-ins, WHO 24h PM2.5 Exposure Calculator, and a consumer-first 4-tab UI.

## Checklist

- [x] Configure live `AQICN_TOKEN` and `GEMINI_API_KEY` as Convex environment variables
- [x] Extend Convex schema (`airQualityReadings` forecasts/wind/pressure, `userProfiles`, `symptomLogs`, `agentMessages`, `dailyBriefings`)
- [x] Upgrade `computeUserContext` with health profile conditions, 24h symptoms, and custom AQI ceiling + add EPA PM2.5 µg/m³ & WHO 24h exposure estimator
- [x] Implement `convex/profile.ts` (profile & symptom check-in queries/mutations)
- [x] Upgrade `convex/airQuality.ts` with live WAQI station search, multi-day forecast parsing, PM2.5 exposure integration, and hourly auto-refresh cron
- [x] Implement `convex/aiAgent.ts` with `gemini-3.5-flash-lite`, 4 native tool-calling actions (`fetch_city_air_quality`, `search_local_stations`, `update_health_profile`, `log_symptom_checkin`), automatic EN/TH language detection, and EN/TH Daily Briefings
- [x] Build upgraded tabbed UI (`HeroStatusBanner`, `AiBriefingCard`, `AiCoachPanel`, `HealthProfileAndExposurePanel`, upgraded `UserContextAndAqiPanel`, `App.tsx`, `index.css`)
- [x] Verify live AQICN feeds, live station search (`chiang mai` → 10 stations including City Hall AQI 93, Yupparaj AQI 66), and multi-day PM2.5 forecast
- [x] Verify Gemini Daily Briefing (EN), English multi-tool calling (`update_health_profile` + `log_symptom_checkin` persisting live to Convex), and automatic Thai follow-up response
- [x] Verify `npm run build` and `npx tsc --noEmit` with 0 errors and zero unhandled browser errors
- [x] Build Create Account, Medical Record & AI Precision Context 3-step wizard (`AccountSetupModal.tsx`), `by_email` sign-in recovery, age/smoking sensitivity rules, and full Gemini prompt + tool integration
- [x] Update `README.md`, `files.md`, `changelog.md`, and `task.md`

## Verification Results (Phase 2)

- `npm run build && npx tsc --noEmit`: passed cleanly (`dist/` built in 1.67s, 0 TypeScript errors).
- Live AQICN verification:
  - Chiang Mai station loaded live (`AQI 66`, PM2.5 forecast peaking at `124` over next 48h, Thailand PCD + WAQI attribution).
  - Live `Find Stations` returned 10 real Chiang Mai monitors (`Chiang Mai AQI 66`, `City Hall, Chiangmai AQI 93`, `Yupparaj Wittayalai School AQI 66`, etc.).
- Live Gemini (`gemini-3.5-flash-lite`) verification:
  - **Overview → Briefing (EN)**: Generated 4-part personalized action plan referencing live Chiang Mai AQI 66, 48h forecast 123–124, Garmin HRV 44ms (-30.4%), Body Battery 29/100, RHR +8 bpm, N95 mask, and HEPA purifier.
  - **AI Coach → English multi-tool turn**: Invoked `update_health_profile` (`asthma · runner`) and `log_symptom_checkin` (`dry_throat · mild`), replying in clear English with personalized plan and safety note.
  - **AI Coach → Thai follow-up**: Automatically replied in natural Thai referencing all live Garmin + Chiang Mai + asthma + dry throat context.
  - **Health & Exposure tab**: Confirmed persisted `Asthma` profile state, `dry throat (mild)` symptom log stamped with `AQI 66 · HRV 44ms · SpO2 94%`, and live WHO 24h PM2.5 exposure (`0.2× WHO limit`, `-44%` mask/HEPA reduction).
