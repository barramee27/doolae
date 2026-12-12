# Task Tracker (`task.md`)

## Scope

Production-ready **Garmin Health integration** for **doolae** (Convex + Vite + React + TypeScript) with **zero mock/demo data**:
1. Connect a **real personal Garmin watch locally (and in production)** right away using **Garmin's official Connect Personal API** (`https://personal.connectapi.garmin.com`).
2. Keep **Garmin Connect Developer Program OAuth 2.0 PKCE + Push/Ping/Deregistration webhooks** ready for multi-user production deployments.
3. Pair real Garmin `userContext` with live **AQICN (`https://aqicn.org/api`)** air-quality data requiring a real `AQICN_TOKEN` (no WAQI `demo`/Shanghai fallback).

## Checklist

- [x] Research Garmin's official Personal API (`garmin/connect-personal-api-python` & Personal API OpenAPI schema: token exchange, `DailySummaryV2`, HRV, Sleep, SpO2, HTTP 204 quirks)
- [x] Remove all mock/demo schemas, actions, webhook bypasses, WAQI `demo` fallback, and demo UI buttons across `convex/` and `src/`
- [x] Add server-only `garminPersonalKeys` table and tighten schema (`connectionMode: "personal" | "oauth"`, `source: "garmin"`)
- [x] Implement `convex/garminPersonalHelpers.ts` (JWT `exp`/`sub` decoder, local date-window helper, defensive parsers for DailySummaryV2, HRV, Sleep, and SpO2)
- [x] Implement `connectGarminPersonalApi`, `syncGarminPersonalNow`, `syncAllPersonalConnections` (30-min cron), and unified `disconnectGarmin`
- [x] Surface clean user-facing `ConvexError` messages (no raw stack traces in UI)
- [x] Update frontend for side-by-side real Garmin Personal API Key + Business OAuth 2.0 PKCE onboarding and strict `AQICN_TOKEN` configuration guidance
- [x] Verify `npm run typecheck`, `npm run build`, parser unit assertions, anonymous local Convex push, live HTTP endpoints, and headless Playwright browser verification
- [x] Update `README.md`, `files.md`, `task.md`, `changelog.md`, commit, push, and open PR

## Key Architectural Decisions

1. **Zero mock/demo data**: Removed `buildDemoGarminPayloads`, `connectDemoAndSeed`, `simulateDemoWebhookSync`, `X-Doolae-Demo`, `"demo"` schema literals, and the WAQI `"demo"` token fallback. All code paths are strictly production-grade.
2. **Real local Garmin via Garmin Personal API**: Uses `POST https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token` (`Authorization: ApiKey <key>`, plain-text 24h JWT response), auto-refreshes when `< 1 hour` remains or on `401`, and syncs the last 7 local days of real watch data immediately on connect plus every 30 minutes via `convex/crons.ts`.
3. **Strict server-side credential isolation**: Both `garminTokens` (OAuth 2.0) and `garminPersonalKeys` (Personal API key + cached JWT) are read/written exclusively by `internalQuery`/`internalMutation` and deleted immediately on disconnect.
4. **Clean `ConvexError` propagation**: Server validation and upstream Garmin/AQICN HTTP rejections throw `ConvexError` so the React UI displays crisp actionable error messages without exposing server stack traces.

## Verification Results

- `CONVEX_AGENT_MODE=anonymous npx convex dev`: all 12 tables, 24 indexes (including `garminPersonalKeys.by_user` and `garminConnections.by_mode_status`), and `staticHosting` pushed cleanly.
- `npm run typecheck` (`tsc -b --noEmit && tsc -p convex/tsconfig.json --noEmit`): passed with 0 errors.
- `npm run build`: passed cleanly (`dist/` bundle built in ~1.7s).
- Parser unit assertions (`convex/garminPersonalHelpers.ts`): all JWT, date window, DailySummaryV2, HRV, Sleep, and SpO2 assertions passed.
- HTTP smoke tests (`http://127.0.0.1:3211`): `GET /api/garmin/webhooks/health` -> `200 OK`; `POST /api/garmin/webhooks` -> `200 OK`.
- Headless browser verification (`http://127.0.0.1:5173`):
  - Zero console errors and zero failed network requests on load.
  - Zero mock/demo strings or buttons anywhere on the page.
  - Empty Personal API key submit shows clean warning banner.
  - Invalid Personal API key calls real `https://personal.connectapi.garmin.com` and renders clean single-sentence `ConvexError` banner with zero stack traces.
  - Single-line non-wrapping status pills verified visually.
