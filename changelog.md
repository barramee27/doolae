# Changelog (`changelog.md`)

## 2026-12-12 — Production-Only Garmin Personal API + Removal of All Mock/Demo Data

### Added
- **Garmin Connect Personal API integration (`convex/garminPersonalHelpers.ts`, `convex/garmin.ts`, `convex/garminData.ts`, `convex/crons.ts`)**:
  - Added server-side-only `garminPersonalKeys` table storing Personal API key / env-key mode and cached 24-hour JWT bearer token.
  - Added `connectGarminPersonalApi` action exchanging a Garmin Connect Personal API Key at `POST https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token`, verifying account access via `/userprofile-service/userprofile/settings`, and syncing the last 7 local days of real data (`DailySummaryV2`, HRV daily summaries, Sleep summaries, and SpO2 acclimation fallback).
  - Added `syncGarminPersonalNow` manual refresh action and `syncAllPersonalConnections` 30-minute scheduled cron job with automatic bearer token refresh (`< 1 hour` remaining or HTTP `401` retry).
  - Added `GARMIN_PERSONAL_API_KEY` and `GARMIN_PERSONAL_API_BASE_URL` typed optional env vars in `convex/convex.config.ts`.
- **Two-path production onboarding UI (`src/components/GarminOnboardingStep.tsx`)**:
  - Side-by-side **Garmin Personal API Key** (works locally right now with password-masked input, optional server env-key connect button, and 3-step Garmin Connect Web guide) and **Garmin OAuth 2.0 PKCE + Webhooks** card.
  - Manual **Sync Garmin Now** and **Disconnect Garmin** actions that wipe server-side credentials.
- **Clean user-facing error handling**: Switched expected Garmin/AQICN rejection errors to `ConvexError` and unwrapped `err.data` cleanly in the frontend so banners show actionable messages without server stack traces.

### Removed
- Removed **all mock and demo code** across backend and frontend:
  - Deleted `buildDemoGarminPayloads`, `DemoScenario`, `connectDemoAndSeed`, `simulateDemoWebhookSync`, `upsertDemoConnection`, `X-Doolae-Demo` header bypass, and `"demo"` literals from `convex/schema.ts`.
  - Removed WAQI `"demo"` (Shanghai) fallback in `convex/airQuality.ts`; `AQICN_TOKEN` is now strictly required, with an inline configuration guide when unset.
  - Removed all Demo Mode banners, simulation buttons, and demo status badges from the React UI.

### Fixed
- Added `white-space: nowrap; flex-shrink: 0;` to `.pill` in `src/index.css` so status badges render cleanly on a single line.

---

## 2026-12-12 — Initial Garmin Health API Integration & AQICN Personalization (PR #1)

- Scaffolded Vite + React 19 + TypeScript + Convex + `@convex-dev/static-hosting`.
- Implemented Garmin Connect Developer Program OAuth 2.0 PKCE (`/api/garmin/oauth/start`, `/api/garmin/oauth/callback`), Push/Ping/Deregistration/Permissions webhooks (`/api/garmin/webhooks`), reactive `api.garminData.getUserContext`, and live AQICN (`https://aqicn.org/api`) personalized advisory.
